# クラウド問題集（/infra/cloud）

大人の学び直し向けに、AWS を例にクラウドを学ぶ。仕分けと、ページの中で動く小さな模型（だれに何を許すか・届くか・請求の見込み・混み具合と台数）を触りながら進める。本物のアカウントは使わず、打った内容も外へ送らない。

## 範囲

第1部は、AWS が公開している AWS Certified Cloud Practitioner（CLF-C02）の試験ガイドに合わせた。2026-12-23 に docs.aws.amazon.com のガイド（4つの分野、範囲に入るサービス、入らないサービス）を要約を通して読んだ。次の版（CLF-C03）の発表は見つからなかった。試験の画面と実際の問題は見ていない。第2部「設計編」は次の節。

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

### 設計編（第2部）

AWS Certified Solutions Architect - Associate（SAA-C03）の試験ガイドに合わせた（2026-12-23 に同じ方法で読んだ。4つの分野は 30・26・24・20%。次の版の発表は見つからなかった）。第1部の知識を前提に、条件を読んで作りを選ぶことを練習する。項目と番号の対応は `src/tools/infra/cloud/catalog.ts`（`s1.1` は分野1の課題1）。

| 番号 | 中身（要約） |
| --- | --- |
| s1.1 | 複数アカウントの権限、フェデレーション、最小権限、責任共有、ルートと MFA、ロール・STS・切りかえ・アカウントまたぎ、Control Tower と SCP、リソースポリシー、ディレクトリの連携 |
| s1.2 | 認証情報の守り方、エンドポイント、ポートと通信、Cognito・GuardDuty・Macie、DDoS・SQLインジェクション、VPC の部品と層分け、Shield・WAF・Identity Center・Secrets Manager、VPN・Direct Connect |
| s1.3 | データの統制・復旧・保存期間と分類、保管中と転送中の暗号化、鍵のポリシーとローテーション、証明書の更新、バックアップと複製、ライフサイクル |
| s2.1 | API、マネージドサービス、キャッシュ、マイクロサービス（ステートレス）、イベント駆動、縦横のスケーリング、エッジ、コンテナ、ロードバランサー、多層、キューと配信、サーバーレス、ストレージの種類、リードレプリカ、ワークフロー |
| s2.2 | AZ・リージョン・Route 53、災害への4つの備えと RPO・RTO、フェイルオーバー、イミュータブル、RDS Proxy、クォータとスロットリング、耐久性と複製、X-Ray、指標、単一障害点、直せない古いアプリ |
| s3.1 | S3・EFS・EBS・FSx の速さと伸び、ハイブリッドのストレージ |
| s3.2 | Batch・EMR・Fargate、Auto Scaling の指標と条件、独立に伸ばす、インスタンスタイプ、Lambda のメモリ |
| s3.3 | 読み書きの型、容量ユニット・Provisioned IOPS、接続とプロキシ、エンジン、同種・異種の移行、レプリカ、キャッシュ |
| s3.4 | CloudFront・Global Accelerator、サブネットの層・ルーティング・アドレス、ALB、VPN・Direct Connect・PrivateLink、世界・ハイブリッド・多層の作り |
| s3.5 | Athena・Lake Formation・Quick、取り込みの頻度、DataSync・Storage Gateway、Glue、Kinesis、大きさと速さ、データレイク、形式の変換（csv → parquet） |
| s4.1 | ストレージのクラスと階層、HDD と SSD、ライフサイクル、控えと保管、移し方、大きさ |
| s4.2 | 買い方、ファミリーと大きさ、サーバーレスとコンテナ、スケーリング、ロードバランサーの種類、本番とそれ以外の稼働の差 |
| s4.3 | エンジンと種類、控えと保存期間、キャッシュ、接続プロキシ、容量、移行 |
| s4.4 | NAT の置き方、つなぎ方、転送料を減らす道（AZ・リージョン・外・エンドポイント）、CDN、帯域 |

範囲に入るサービスのうち、受け付けや提供を終えたもの（Data Pipeline、Application Discovery Service、Proton、Snow Family の一部など）は、いまの状態を確かめて一言だけ触れる。

## 通しのテスト

`/infra/cloud/exam/clf` と `/infra/cloud/exam/saa`（2026-12-23 の持ち主の希望）。本番と同じ65問（採点される50問と、されない15問を合わせた数）を、試験ガイドの分野の割合で、自作の問題から受けるたびに選び直す。時間は90分と130分。時間を計って最後に採点する受け方と、1問ずつ答え合わせする受け方がある。途中の状態はそのブラウザの中だけに残る。本番との違い（本番には正解が2つ以上の問題がある、合格点は換算した点）はページに書いた。数は 2026-12-23 に認定のページと試験ガイドで確かめた。画面・選び方・途中の状態の保存は `src/tools/infra/exam/` にあり、コンテナ問題集と共有する。

## 名前

AWS の商標の手引き（aws.amazon.com/trademark-guidelines、2026-12-21 時点）は、AWS の商標を製品名・ドメインに入れないよう求め、事実としての言及と URL のパスは許している。だから書名は「クラウド問題集」、URL は `/infra/cloud`。サービスの名前は本文で事実として使い、ロゴとアイコンは使わない。試験名は、書名・授業・実技・問題には入れない。何の試験の範囲かを伝える所（ページの上の「対応している試験」、テスト、下の範囲の説明）だけに事実として書き、非公式であることを添える。商標の持ち主は下の説明に書く。問題はすべて自作。

## 確かめ方

- 模型: `src/tools/infra/cloud/lab/`。`cloud.test.mjs` が、決まりどおりに動くかを例で確かめる。本物の AWS とは比べていない（アカウントを使わない）。省いたものは各ファイルの冒頭に書いた。
- 実技・計算: `scripts/infra/cloud/verify.mjs`（模範解答で全部できる、始めからできていない、正解の選択肢だけが条件を満たす）
- 形と言葉: `scripts/verify_infra.py --book cloud`
- 内容: 書いたのとは別の Claude が答えを伏せて解き、公式の文書で確かめて直した（`scripts/infra/cloud/review.md`）。変わりやすい事実は `scripts/infra/cloud/facts.md`。

サービスの名前・サポートプラン・無料利用枠・受け付けの終わりはよく変わる。年に1回は facts.md から見直す。
