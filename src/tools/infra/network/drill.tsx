import ToolLayout from '../../../components/tool-layout';
import { Link } from '../../../i18n/navigation';
import SubnetDrill from '../net/drill-view';
import { DRILL_KINDS } from '../net/drill';

// /infra/network/drill: subnet questions of every kind, made up on the spot. In Japanese and noindex as the book.
export const handle = { noindex: true };

export default function NetworkDrill() {
  return <>
    <title>サブネット計算ドリル | PAIBOT.app</title>
    <ToolLayout title="サブネット計算ドリル" compact>
      <p>問題はその場で作られるので、何問でも解けます。解き方は<Link href="/infra/network/addressing/subnets">サブネットを計算する</Link>の授業にあります。</p>
      <SubnetDrill kinds={DRILL_KINDS} choose />
    </ToolLayout>
  </>;
}
