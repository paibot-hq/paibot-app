// Who may do what: the order in which AWS weighs policies within one account, as its IAM User Guide describes it ("Policy evaluation
// logic"). An explicit deny anywhere wins; an organization's policy (SCP) must allow it too, and gives nothing by itself; a permissions
// boundary likewise; then one allow, from the caller's or the resource's own policy, is enough; otherwise it is refused.
// Left out: requests from another account, session policies, and most condition operators.
export interface Statement { Effect: 'Allow' | 'Deny'; Action: string | string[]; Resource?: string | string[]; Condition?: Record<string, Record<string, string | string[]>> }
export interface Policy {
  // Whom it is attached to: a user, group or role of `people`, 'org' (an SCP), 'boundary:<name>', or 'resource' (a resource's own policy).
  to: string;
  statements: Statement[];
  // A resource's policy: whom it speaks of (names, or '*').
  principal?: string[];
  // Left out: attached.
  on?: boolean;
}
export interface Request { who: string; action: string; resource: string; text: string; context?: Record<string, string>; service?: string }
export interface PolicyState {
  people: Record<string, { groups?: string[]; root?: boolean }>;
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
  const scp = of(p => p.to === 'org'), boundary = of(p => p.to === `boundary:${request.who}`);
  const own = person.root ? [] : of(p => p.to === request.who || (person.groups ?? []).includes(p.to));
  const resource = of(p => p.to === 'resource' && (p.principal ?? ['*']).some(name => name === '*' || name === request.who));
  const denied = says([...scp, ...boundary, ...own, ...resource], 'Deny');
  if (denied.length) return { verdict: 'deny', by: denied, why: `「${denied[0]}」がはっきり拒否しています。` };
  if (scp.length && !says(scp, 'Allow').length) return { verdict: 'none', by: [], why: '組織のポリシー（SCP）が、この操作を許していません。' };
  if (person.root) return { verdict: 'allow', by: [], why: 'ルートユーザーは、アカウントの中のことを何でもできます。' };
  const granted = says(own, 'Allow'), byResource = says(resource, 'Allow');
  if (byResource.length) return { verdict: 'allow', by: byResource, why: `「${byResource[0]}」が許可しています。` };
  if (granted.length && boundary.length && !says(boundary, 'Allow').length) return { verdict: 'none', by: [], why: 'アクセス許可の境界の外の操作です。' };
  if (granted.length) return { verdict: 'allow', by: granted, why: `「${granted[0]}」が許可しています。` };
  return { verdict: 'none', by: [], why: '許可するポリシーが1つもありません。' };
}
export const policyHolds = (state: PolicyState, want: PolicyWant) => Object.entries(want).every(([n, wanted]) => { const { verdict } = decide(state, state.requests[Number(n)]); return wanted === 'refused' ? verdict !== 'allow' : verdict === wanted; });
