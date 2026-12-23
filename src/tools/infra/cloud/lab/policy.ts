// Who may do what: the order in which AWS weighs policies within one account, as its IAM User Guide describes it ("Policy evaluation
// logic"). An explicit deny anywhere wins; an organization's policy (SCP) must allow it too, and gives nothing by itself; a permissions
// boundary likewise; then one allow, from the caller's or the resource's own policy, is enough; otherwise it is refused.
// A request into another account needs both sides: the caller's own policy and the resource's (a role's trust policy counts as one), and only
// the caller's organization limits it. A key's policy or a role's trust policy (`mustAllow`) has to allow even within one account.
// Left out: session policies, resource control policies, and most condition operators.
export interface Statement { Effect: 'Allow' | 'Deny'; Action: string | string[]; Resource?: string | string[]; Condition?: Record<string, Record<string, string | string[]>> }
export interface Policy {
  // Whom it is attached to: a user, group or role of `people`, 'org' (an SCP; 'org:<OU or account>' for one lower down, and each level that
  // has any must allow), 'boundary:<name>', or 'resource' (a resource's own policy; `resource` says whose, when there are several).
  to: string;
  statements: Statement[];
  // A resource's policy: whom it speaks of (names, or '*').
  principal?: string[];
  resource?: string;
  // Left out: attached.
  on?: boolean;
}
export interface Request { who: string; action: string; resource: string; text: string; context?: Record<string, string>;
  // The account that holds the resource, when it is not the caller's; and whether the resource's own policy must allow in any case.
  account?: string; mustAllow?: boolean;
}
export interface PolicyState {
  // `account`: left out, everyone and everything is in one. `levels`: the SCPs above the person ('org', 'org:開発'); left out, all of them.
  people: Record<string, { groups?: string[]; root?: boolean; account?: string; levels?: string[] }>;
  policies: Record<string, Policy>;
  requests: Request[];
}
export type Verdict = 'allow' | 'deny' | 'none';
export interface Decision { verdict: Verdict; by: string[]; why: string }
// Request number (from 0) → whether it goes through; 'deny' and 'none' tell an explicit from an implicit refusal, 'refused' is either.
export type PolicyWant = Record<string, Verdict | 'refused'>;

const list = <T>(value: T | T[] | undefined): T[] => value === undefined ? [] : Array.isArray(value) ? value : [value];
const like = (pattern: string, value: string, loose = false) => new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`, loose ? 'i' : '').test(value);
const number = (ip: string) => ip.split('.').reduce((sum, part) => sum * 256 + Number(part), 0);
export const inCidr = (ip: string, cidr: string) => { const [net, bits = '32'] = cidr.split('/'), size = 2 ** (32 - Number(bits)); return Math.floor(number(ip) / size) === Math.floor(number(net) / size); };

const TESTS: Record<string, (given: string, wanted: string) => boolean> = {
  StringEquals: (a, b) => a === b, StringLike: (a, b) => like(b, a), Bool: (a, b) => a === b, IpAddress: (a, b) => inCidr(a, b),
};
// The values of one key are alternatives (for a "Not" operator none of them may match); keys and operators must all hold. A key missing
// from the request fails, except for "Not" and "...IfExists".
function holds(condition: Statement['Condition'], context: Record<string, string>) {
  return Object.entries(condition ?? {}).every(([operator, keys]) => {
    const optional = operator.endsWith('IfExists'), name = operator.replace(/IfExists$/, ''), not = /^(StringNot|NotIp)/.test(name);
    const test = TESTS[name.replace('NotEquals', 'Equals').replace('NotLike', 'Like').replace('NotIpAddress', 'IpAddress')];
    if (!test) throw new Error(`no operator ${operator}`);
    return Object.entries(keys).every(([key, values]) => {
      const given = context[key];
      if (given === undefined) return optional || not;
      const some = list(values).some(value => test(given, value));
      return not ? !some : some;
    });
  });
}
const matches = (s: Statement, r: Request) => list(s.Action).some(a => like(a, r.action, true)) && (s.Resource === undefined || list(s.Resource).some(p => like(p, r.resource))) && holds(s.Condition, r.context ?? {});

export function decide(state: PolicyState, request: Request): Decision {
  const person = state.people[request.who];
  if (!person) throw new Error(`nobody called ${request.who}`);
  const on = Object.entries(state.policies).filter(([, p]) => p.on !== false);
  const of = (test: (p: Policy) => boolean) => on.filter(([, p]) => test(p));
  const says = (policies: [string, Policy][], effect: Statement['Effect']) => policies.filter(([, p]) => p.statements.some(s => s.Effect === effect && matches(s, request))).map(([name]) => name);
  const scp = of(p => /^org(:|$)/.test(p.to) && (person.levels?.includes(p.to) ?? true)), boundary = of(p => p.to === `boundary:${request.who}`);
  const own = person.root ? [] : of(p => p.to === request.who || (person.groups ?? []).includes(p.to));
  const resource = of(p => p.to === 'resource' && (!p.resource || like(p.resource, request.resource)) && (p.principal ?? ['*']).some(name => name === '*' || name === request.who));
  const denied = says([...scp, ...boundary, ...own, ...resource], 'Deny');
  if (denied.length) return { verdict: 'deny', by: denied, why: `「${denied[0]}」がはっきり拒否しています。` };
  const levels = [...new Set(scp.map(([, p]) => p.to))];
  if (levels.some(level => !says(scp.filter(([, p]) => p.to === level), 'Allow').length)) return { verdict: 'none', by: [], why: '組織のポリシー（SCP）が、この操作を許していません。' };
  const far = request.account !== undefined && request.account !== person.account;
  if (person.root && !far) return { verdict: 'allow', by: [], why: 'ルートユーザーは、アカウントの中のことを何でもできます。' };
  const granted = says(own, 'Allow'), byResource = says(resource, 'Allow');
  const limited = boundary.length > 0 && !says(boundary, 'Allow').length;
  if (far || request.mustAllow) {
    if (!byResource.length) return { verdict: 'none', by: [], why: far ? '相手のアカウントのリソースの側に、許可がありません。' : 'リソースの側のポリシーが、許可していません。' };
    if (far && !granted.length) return { verdict: 'none', by: [], why: '頼む人の側に、許可がありません。' };
    if (far && limited) return { verdict: 'none', by: [], why: 'アクセス許可の境界の外の操作です。' };
    return { verdict: 'allow', by: [...granted, ...byResource], why: far ? '頼む人の側と、リソースの側の、両方が許可しています。' : `「${byResource[0]}」が許可しています。` };
  }
  if (byResource.length) return { verdict: 'allow', by: byResource, why: `「${byResource[0]}」が許可しています。` };
  if (granted.length && limited) return { verdict: 'none', by: [], why: 'アクセス許可の境界の外の操作です。' };
  if (granted.length) return { verdict: 'allow', by: granted, why: `「${granted[0]}」が許可しています。` };
  return { verdict: 'none', by: [], why: '許可するポリシーが1つもありません。' };
}
export const policyHolds = (state: PolicyState, want: PolicyWant) => Object.entries(want).every(([n, wanted]) => { const { verdict } = decide(state, state.requests[Number(n)]); return wanted === 'refused' ? verdict !== 'allow' : verdict === wanted; });
