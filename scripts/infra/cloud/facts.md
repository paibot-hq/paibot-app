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

## 設計編を書く途中で見つかったもの（2026-12-23。公式ページの要約で確認）

**権限・データ**
- S3 の SSE-C は、2026年4月から新しい汎用バケットでは既定で無効。S3 のパブリックアクセスのブロックは組織全体でも設定できる。
- IAM Identity Center は外部の ID プロバイダーを同時に3つまで。Control Tower はランディングゾーン 4.0 からセキュリティ OU が必須ではない。ロールの連鎖は最大1時間。
- KMS の自動ローテーションは90〜2,560日（既定365日）。取り込んだキーは自動ではできない。AWS マネージドキーは約365日ごと。
- ACM の公開証明書の期間は198日。ALB は HTTPS のターゲットの証明書を検証しない。
- Secrets Manager のマネージドローテーション（Lambda 不要）は RDS・Aurora・DocumentDB・Redshift など。Parameter Store の標準は1万個・4KB。
- CloudFront の VPC オリジンは ALB・NLB・EC2。OAI は legacy で、OAC が推奨。
- S3 オブジェクトロックは既存のバケットでも有効にできる。Backup のボールトロック（コンプライアンス）の猶予は3日以上。

**つなぎ・止まりにくさ**
- SQS は1件最大1MiB。可視性タイムアウトは既定30秒・最長12時間。FIFO は毎秒300回、まとめて3,000件（高スループットで増やせる）。Lambda が受けるときは関数の6倍以上が推奨。
- Step Functions の Express は最長5分。EventBridge のルールの送り先は5つまで。
- API Gateway は、REST が最長29秒（リージョンとプライベートは引き上げを頼める）、HTTP API は30秒。全体で毎秒10,000回、バースト5,000。
- ELB の登録解除の遅延は既定300秒。クロスゾーンは ALB がいつも有効、NLB・GWLB ははじめは無効。
- RDS マルチAZ の切りかわりは60〜120秒、DBクラスターは35秒未満、Aurora（レプリカあり）は60秒未満。
- DynamoDB グローバルテーブルに強い整合性のモード（リージョンはちょうど3つ）。
- Route 53 のヘルスチェックの間隔は30秒か10秒。Resolver の今の名前は Route 53 VPC Resolver。

**速さ・データ・ネットワーク**
- EBS gp3 は1本 80,000 IOPS・2,000MiB/秒・64TiB まで（込みは 3,000・125）。古い 16,000・1,000・16TiB は誤り。io2 は 256,000 IOPS・4,000MiB/秒・64TiB。
- S3 は1プレフィックスで毎秒 GET 11,000・PUT 3,500 以上（GET の古い数字は 5,500）。
- EFS の推奨のスループットモードはエラスティック。「最大I/O」は前の世代。
- CloudFront Functions は、登録したオリジンへ1回だけ通信できるようになった。
- Aurora Serverless は 0〜384 ACU。0 からの再開は約15秒（24時間を超えて止まると30秒以上）。RDS Proxy があると止まらない。
- DynamoDB は書き込み1KB・読み取り4KBで1ユニット、1パーティション毎秒3,000読み取り・1,000書き込み。オンデマンドが既定で推奨。
- Kinesis の1シャードは書き込み毎秒1MB・1,000件、読み取り毎秒2MB。1件は設定で10MiBまで。
- AWS Data Exchange は 2028-02-28 で終了（新規は 2027-01-15 まで）。Snow の機器は、新しい利用者は注文できない（代わりに AWS Data Transfer Terminal、DataSync）。Kinesis Data Analytics for SQL、DMS Fleet Advisor、DataSync Discovery は終了した。
- VPC の CIDR は、はじめ5つまで。`10.` の VPC に `172.16.0.0/12`・`192.168.0.0/16` は足せない。
- Site-to-Site VPN のトンネルは標準1.25Gbps、Transit Gateway か Cloud WAN なら5Gbpsまでのものもある。MACsec は10・100・400Gbps の専用接続だけ。
- S3 のゲートウェイ型エンドポイントは、オンプレミス・Transit Gateway・ピアリングの先からは使えない。

**費用**
- Compute Savings Plans は最大66%、EC2 Instance Savings Plans は最大72%。Database Savings Plans は最大35%。Fargate Spot は最大70%引き。
- 128KB より小さい物は、はじめの設定ではライフサイクルで移らない。EBS のスナップショットのアーカイブは最低90日。RDS の手動停止は7日まで。

## 設計編の見直しで分かったこと（2026-12-23。公式ページの要約で確認）

- Control Tower のランディングゾーン 4.0 からは、必須のコントロールがはじめからは付かない。アカウントの名前は CloudTrail administrator（旧 Log archive）と Config aggregator（旧 Audit）で、AWS Config の記録は後者に集まる。
- ACM は2026年7月から ACME に対応（公開証明書、45日）。書き出した証明書も更新の対象。
- Shield Advanced の専門チーム（SRT）に頼むには、対象の有料サポートプランも要る。Direct Connect の SLA も Enterprise のサポートプランが条件に入る。
- Secrets Manager には、提携先の外部サービス向けの、関数のいらないローテーションがある。S3 オブジェクトロックには「可変の保持」（event hold）が加わった。
- Transit Gateway に 1:1 NAT（2026年10月）。番号が重なる VPC をつなげる。リージョナルの NATゲートウェイには自動と手動がある。仮想プライベートゲートウェイは合わせて 1.25Gbps まで。VPC Resolver のエンドポイントは番号が2つ以上必須。
- EventBridge の新しいカスタムイベントバスは、出来事を1〜365日ためて順番に読み返せる。「残らない」と言えるのはルールで振り分ける形だけ。
- S3 Files を使うと S3 もフォルダーとして開ける。「フォルダーとして開けるのは EFS だけ」とは書かない。
- ECS のマネージドインスタンスは OS の更新を AWS が行い、最長14日で入れかわる。OS に自分でソフトは入れられない。
- S3 Transfer Acceleration は大阪では使えない（東京は使える）。
- Snowball Edge は 2025-11-07 から新規不可。製品ページは「商用リージョンで 2026-12-31 にサポート終了」と案内。2027年になったら `data-pipelines/transfer` の文を直す。
- Data Firehose の Parquet 変換は、届け先が S3 で、JSON の記録のときだけ。
- Lake Formation の許可は、互換用の `IAMAllowedPrincipals` を外し、S3 の場所を登録してはじめて効く。S3 を直接読める人には効かない。
- Kinesis の上限の表には、1シャードの読み取りに「毎秒2,000件」も並ぶ（1回の読み取りは1万件・毎秒5回とも書かれている）。授業は量で数える。
