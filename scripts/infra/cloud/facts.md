# 変わりやすい事実（2026-12-23 に AWS の公式ページで確認）

書く人・確かめる人の共通のメモ。ここにないことや怪しいことは、自分で公式の文書（docs.aws.amazon.com、aws.amazon.com）を読む。

- 認定の試験ガイド（CLF-C02）は現行。範囲の一覧に載る名前が古いままのものがあるので、本文では今の名前を先に書き、旧名を一度だけ「（旧 …）」と添える。
- **サポートプラン**（docs awssupport/latest/user/aws-support-plans）: 今は Basic・AWS Business Support+・AWS Enterprise Support・AWS Unified Operations の4つ。Developer・Business・Enterprise On-Ramp は 2027-01-01 で終わる（GovCloud を除く）。応答の目標: 事業が止まる障害で、Business Support+ は30分以内、Enterprise は15分以内、Unified Operations は5分以内（インシデント管理の技術者から）。本番の停止は3つとも1時間以内、本番の不調4時間以内、不調12時間以内、一般の質問24時間以内。担当の TAM は Enterprise と Unified Operations。Basic は請求・アカウントの相談と上限の引き上げ、文書、re:Post、ヘルス。Trusted Advisor の全項目と Support API は Business Support+ から。最低料金は Business Support+ が1アカウント月29ドル、Enterprise が月5,000ドル。
- **無料利用枠**（docs awsaccountbilling free-tier）: 新しい利用者は登録で100ドル、課題をこなすと最大100ドルのクレジット。無料プランは最長6か月かクレジットを使い切るまでで、請求は起きない。有料プランは従量課金。「いつでも無料」の枠（30以上のサービス）は両方で使える。「12か月無料」は新しい利用者向けの説明としては古い。
- **新しい利用者の受け付けを終えたもの**（docs general/latest/gr/maintenance_services）: AWS Migration Hub、AWS Application Discovery Service、AWS Audit Manager、AWS App Runner、CloudTrail Lake、Amazon WorkSpaces Secure Browser（2026-09-29 発表）、Amazon Q Business、Amazon Kendra、Simple AD、AWS Cloud9、S3 Select、S3 Object Lambda、Systems Manager の Change Manager・Incident Manager・Application Manager、SageMaker の Clarify・Ground Truth・Model Monitor など。触れるなら「新しい利用者の受け付けは終わっている」と書き、主役や問題の正解にしない（試験ガイドに名前が残るものは役割を一言だけ）。
- **名前の変更**: Amazon QuickSight → Amazon Quick Sight → **AWS Quick Sight**（2026-11-09 から。全体の製品は AWS Quick）。Amazon AppStream 2.0 → **Amazon WorkSpaces Applications**。Amazon SageMaker → **Amazon SageMaker AI**。AWS SSO → AWS IAM Identity Center。Security Hub は2つに分かれ、これまでの点検の機能は **AWS Security Hub CSPM**、つなげて優先順位を付けるほうが AWS Security Hub。

書く途中で見つかったもの（2026-12-23。公式ページの要約で確認）

- AWS Application Migration Service は 2026年6月から **AWS Transform MGN**。
- AWS Lambda の1回の実行時間の上限は、2026-11-19 から**30分**（それまで15分）。
- Amazon EBS に、2つの AZ に複製するマルチAZボリュームと、使った分だけ課金する種類が加わった。「EBS は必ず1つの AZ」「必ず用意した大きさで課金」と言い切らない（「ふつうの EBS ボリューム」と限定する）。
- NATゲートウェイに、AZ をまたぐ「リージョナル」が加わり、勧められている。
- AWS IQ は 2026-05-20 で終了。リザーブドインスタンスより Savings Plans が勧められている。
- Amazon Connect の電話の窓口は **Amazon Connect Customer**（「Amazon Connect」は仕事向け AI の一群の名前になった）。
- WorkSpaces Pools は 2026-07-31 で受け付け終了、2027-12-31 で終了。WorkSpaces Secure Browser の新しい利用者は 2026-10-29 まで。
- Amazon Q Developer のコンソールのチャットは AWS assistant に改名。IDE の拡張は 2027-04-30 に終了。Amazon Q Business は 2026-07-31 で受け付け終了。
- EventBridge に新しいカスタムイベントバスが出て、これまでのものは classic。
- Kinesis Data Firehose → **Amazon Data Firehose**、Kinesis Data Analytics → **Amazon Managed Service for Apache Flink**。
- X-Ray の SDK とデーモンのサポートは 2027-02-25 で終わる（後継は OpenTelemetry）。
- ルートユーザーの MFA は、全種類のアカウントで必須。

確かめ直しで見つかったもの（2026-12-23）

- 新しい登録のしかた「Sign up for AWS (new)」で作ったアカウントには、ルートユーザーがなく、AWS Builder ID が持ち主になる。ルートの話は「ルートユーザーのあるアカウントでは」と限定する。
- Amazon Macie の、はじめから入っている探し方は、日本の電話番号・住所・口座番号と、漢字の氏名に未対応（カード番号は国を問わない）。
- ACM のメールでの検証は、新しい申し込みが 2027-03-31、更新が 2027-09-30 で終わる。DNS での検証を勧める。
- RDS Custom for Oracle は 2027-03-31 でサポート終了。
- 別リージョンへの転送の値段は送り元と送り先の組み合わせで変わる。「AZ の間よりいつも高い」は誤り。
- AZ の名前と実際の場所の対応がアカウントで違うのは、2025年11月より前に作ったアカウントの、東京など一部のリージョンだけ。
- Amazon EC2 Auto Scaling が見るヘルスチェックは、はじめは EC2 のものだけ。ロードバランサーのヘルスチェックは、使うように設定する。
