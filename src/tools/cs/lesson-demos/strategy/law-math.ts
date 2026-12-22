// strategy/law's demos (./law.tsx): what protects each part of an app, and who may tell a worker what to do under each contract.
// Checked against the laws in force in December 2026 (the lesson's last formal section lists them).

export const RIGHTS = [
  { id: 'copyright', label: '著作権', how: '手続きは要らず、作った時に生まれる', span: '原則、作者の死後70年まで' },
  { id: 'patent', label: '特許権', how: '特許庁に出願し、審査を通って登録される', span: '出願の日から20年' },
  { id: 'design', label: '意匠権', how: '特許庁に出願し、審査を通って登録される', span: '出願の日から25年' },
  { id: 'trademark', label: '商標権', how: '特許庁に出願し、審査を通って登録される', span: '登録の日から10年。何度でも更新できる' },
  { id: 'secret', label: '営業秘密', how: '登録はない。秘密として管理し続ける', span: '期限はないが、知れ渡ると守られない' },
] as const;
export type RightId = typeof RIGHTS[number]['id'];

export interface Part { id: string; label: string; answer: RightId; why: string }
export const PARTS: readonly Part[] = [
  { id: 'name', label: '店とアプリの名前、ロゴ', answer: 'trademark', why: '誰の商品やサービスかを見分ける目印は、商標として守ります' },
  { id: 'code', label: 'プログラムのコード', answer: 'copyright', why: '書かれたプログラムは、創作的な表現として著作物になります' },
  { id: 'method', label: '席を自動で決める新しい方法', answer: 'patent', why: '技術的なアイデアそのものを守るのは特許です。著作権は表現しか守りません' },
  { id: 'screen', label: '操作画面の新しいデザイン', answer: 'design', why: '登録した画面のデザインは、意匠として守られます' },
  { id: 'knowhow', label: '社外に出さない来客予測のこつ', answer: 'secret', why: '特許を出願すると内容が公開されます。隠して使うなら、営業秘密として管理します' },
];
// What a wrong pick runs into.
export const MISS: Record<RightId, string> = {
  copyright: '著作権が守るのは創作的な「表現」です',
  patent: '特許権が守るのは技術的な「アイデア」（発明）です',
  design: '意匠権が守るのは物や画面の「見た目のデザイン」です',
  trademark: '商標権が守るのは、誰のものかを示す「目印」です',
  secret: '営業秘密が守るのは、秘密にしている役に立つ情報です',
};

export const CONTRACTS = [
  { id: 'work', label: '請負', company: '開発会社', name: '請負契約', promise: '仕事の完成を約束する' },
  { id: 'mandate', label: '準委任', company: '開発会社', name: '準委任契約', promise: '注意を尽くして作業することを約束する' },
  { id: 'dispatch', label: '派遣', company: '派遣会社', name: '派遣契約', promise: '働く人を派遣することを約束する' },
] as const;
export type ContractId = typeof CONTRACTS[number]['id'];
export const ACTS = [
  { id: 'order', label: '作業の順を指示' },
  { id: 'overtime', label: '残業を指示' },
  { id: 'fix', label: '不具合の修理を求める' },
  { id: 'pick', label: '面接で人を選ぶ' },
] as const;
export type ActId = typeof ACTS[number]['id'];
export type Verdict = 'ok' | 'care' | 'bad';

const OUTSIDE = '指示するのは、雇っている開発会社です。店が直接指示すると、契約の名前に関係なく、実態は派遣だと判断されるおそれがあります（偽装請負）';
export const VERDICTS: Record<ContractId, Record<ActId, { verdict: Verdict; why: string }>> = {
  work: {
    order: { verdict: 'bad', why: OUTSIDE },
    overtime: { verdict: 'bad', why: `働く時間を決めるのも指示の1つです。${OUTSIDE}` },
    fix: { verdict: 'ok', why: '完成したものが契約の内容に合わなければ、直すように会社に求められます' },
    pick: { verdict: 'bad', why: '誰に作業させるかは、開発会社が決めることです。発注者が人を選ぶと、偽装請負と判断される理由になります' },
  },
  mandate: {
    order: { verdict: 'bad', why: OUTSIDE },
    overtime: { verdict: 'bad', why: `働く時間を決めるのも指示の1つです。${OUTSIDE}` },
    fix: { verdict: 'care', why: '仕事の完成は約束されていないので、結果が思いどおりでないだけでは求められません。やるべき作業や注意を怠ったかどうかの話になります' },
    pick: { verdict: 'bad', why: '誰に作業させるかは、開発会社が決めることです。発注者が人を選ぶと、偽装請負と判断される理由になります' },
  },
  dispatch: {
    order: { verdict: 'ok', why: '派遣では、受け入れた側（派遣先）が日々の仕事を指示します' },
    overtime: { verdict: 'care', why: '指示はできますが、派遣会社の労使協定（36協定）と派遣契約の範囲の中だけです' },
    fix: { verdict: 'care', why: '派遣会社は、仕事の完成を約束していません。直す作業は、派遣先が本人に指示します' },
    pick: { verdict: 'bad', why: '派遣では、働き始める前の面接などで人を選ばないように、法律と国の指針が求めています（直接雇うことを予定した紹介予定派遣は別です）' },
  },
};
// Who gives the daily orders.
export const commander = (contract: ContractId): 'client' | 'company' => contract === 'dispatch' ? 'client' : 'company';
