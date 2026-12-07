一元配置の分散分析。水準数 k、全体の個数 N。群間平方和 S_A の自由度 k − 1、群内平方和 S_E の自由度 N − k、平均平方 = 平方和 / 自由度、F = (S_A/(k−1)) / (S_E/(N−k))。
- 平方和と個数から F 値: 3問（値が割り切れるように）。
- 群間の平均平方、または群内の自由度: 2問。
小さな数（3 群 × 各 5 個など）で、平方和は文章で与える（データから計算させない）。誤答は自由度を k や N にする、平方和のまま比をとる、分子と分母の取り違えから作る。
必ず word（ja・en・zh の文章と単位）を付けた文章題にする。word のない問題は不可。question は文章から立てた式。steps は各行が答えと等しい式の連なりにする（途中の量だけを書いた行は不可）。

Keep every `word.prompt` under 330 characters in each language (the English one is the longest; the validator rejects more than 400): state the data tersely and do not restate the formula in the prompt.
