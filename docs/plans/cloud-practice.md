# クラウド問題集（/infra/cloud）

大人の学び直し向けに、AWS を例にクラウドを学ぶ。仕分けと、ページの中で動く小さな模型（だれに何を許すか・届くか・請求の見込み・混み具合と台数）を触りながら進める。本物のアカウントは使わず、打った内容も外へ送らない。

## 範囲

第1部は、AWS が公開している AWS Certified Cloud Practitioner（CLF-C02）の試験ガイドに合わせた。2026-12-23 に docs.aws.amazon.com のガイド（4つの分野、範囲に入るサービス、入らないサービス）を要約を通して読んだ。次の版（CLF-C03）の発表は見つからなかった。試験の画面と実際の問題は見ていない。第2部（ソリューションアーキテクト アソシエイト、SAA-C03）はこのあと作る。

| 番号 | 中身（要約） | 項目 |
| --- | --- | --- |
| 1.1 | クラウドの価値: 世界の設備、高可用性、弾力性、俊敏性 | concepts/cloud、foundation/regions、compute/scaling |
| 1.2 | Well-Architected の6つの柱と違い | concepts/well-architected |
| 1.3 | 移行の利点と進め方、CAF、データベースの複製などの移行のしかた | concepts/migration |
| 1.4 | 固定費と変動費、自前の費用、BYOL と込みのライセンス、適正な大きさ、自動化、規模の経済 | concepts/economics |
| 2.1 | 責任共有モデル、サービスで変わる境目（RDS・Lambda・EC2） | security/responsibility |
| 2.2 | コンプライアンス情報（Artifact）、国・業界の違い、守り方（Inspector・Security Hub・GuardDuty・Shield）、暗号化（保管中・転送中）、CloudWatch・CloudTrail・Config・アクセスの報告、サービスで違う要件 | security/encryption・protection・detection・compliance、operations/monitoring・organizations |
| 2.3 | IAM、ルートの保護、最小権限、Identity Center、アクセスキー・パスワードポリシー・秘密の置き場所（Secrets Manager・Systems Manager）、MFA、アカウントをまたぐロール、グループ・ユーザー・カスタム/管理ポリシー、ルートだけの作業、フェデレーション | security/iam・root・sign-in |
| 2.4 | WAF・Firewall Manager・Shield・GuardDuty、マーケットプレイスの他社製品、情報の場所（ナレッジセンター、セキュリティのページとブログ）、Trusted Advisor | security/protection・detection・compliance、billing/resources |
| 3.1 | API・SDK・CLI、コンソール、IaC、一度きりとくり返し、クラウド・ハイブリッド・オンプレミス | foundation/access、operations/automation |
| 3.2 | リージョン・AZ・エッジ、複数 AZ、単一障害点を共有しない、複数リージョンの理由（災害、継続、近さ、データの主権） | foundation/regions、network/delivery |
| 3.3 | EC2 のタイプ、ECS・EKS、Fargate・Lambda、Auto Scaling の弾力性、ロードバランサー | compute/* |
| 3.4 | EC2 に入れるか任せるか、RDS・Aurora、DynamoDB、ElastiCache、DMS・SCT | database/*、concepts/migration |
| 3.5 | VPC の部品、NACL・セキュリティグループ・Inspector、Route 53、VPN・Direct Connect | network/* |
| 3.6 | オブジェクトストレージの用途、S3 のクラス、EBS・インスタンスストア、EFS・FSx、Storage Gateway、ライフサイクル、AWS Backup | storage/* |
| 3.7 | AI/ML のサービスと仕事、分析のサービス（Athena・Kinesis・Glue・Quick） | services/ai・analytics |
| 3.8 | EventBridge・SNS・SQS、Connect・SES、サポート、CodeBuild・CodePipeline・X-Ray、WorkSpaces の仲間、Amplify、IoT Core | services/messaging・applications、operations/monitoring・automation、billing/support |
| 4.1 | オンデマンド・RI（柔軟性、組織での共有）・スポット・Savings Plans・専有・キャパシティ予約、データ転送、ストレージの料金 | billing/purchasing・charges、storage/storage-classes |
| 4.2 | Budgets・Cost Explorer・Pricing Calculator、一括請求、コスト配分タグ、使用状況レポート | billing/cost-tools、operations/organizations |
| 4.3 | 文書、規範的ガイダンス、ナレッジセンター、re:Post、サポートプラン、Trusted Advisor・Health Dashboard・Health API、悪用の報告、パートナー、マーケットプレイス、プロフェッショナルサービス、ソリューションアーキテクト | billing/support・resources、operations/monitoring |

## 名前

AWS の商標の手引き（aws.amazon.com/trademark-guidelines、2026-12-21 時点）は、AWS の商標を製品名・ドメインに入れないよう求め、事実としての言及と URL のパスは許している。だから書名は「クラウド問題集」、URL は `/infra/cloud`。サービスの名前は本文で事実として使い、ロゴとアイコンは使わない。試験名は範囲の説明の1か所だけで、非公式であることと商標の持ち主を添える。問題はすべて自作。

## 確かめ方

- 模型: `src/tools/infra/cloud/lab/`。`cloud.test.mjs` が、決まりどおりに動くかを例で確かめる。本物の AWS とは比べていない（アカウントを使わない）。省いたものは各ファイルの冒頭に書いた。
- 実技・計算: `scripts/infra/cloud/verify.mjs`（模範解答で全部できる、始めからできていない、正解の選択肢だけが条件を満たす）
- 形と言葉: `scripts/verify_infra.py --book cloud`
- 内容: 書いたのとは別の Claude が答えを伏せて解き、公式の文書で確かめて直した（`scripts/infra/cloud/review.md`）。変わりやすい事実は `scripts/infra/cloud/facts.md`。

サービスの名前・サポートプラン・無料利用枠・受け付けの終わりはよく変わる。年に1回は facts.md から見直す。
