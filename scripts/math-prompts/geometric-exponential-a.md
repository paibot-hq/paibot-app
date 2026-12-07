幾何分布と指数分布。幾何分布（初めて成功するまでの回数、成功確率 p）: P(X = k) = (1−p)^{k−1} p、平均 1/p、分散 (1−p)/p^2。指数分布（平均 1/λ）: P(X > t) = e^{−λt}、平均 1/λ、分散 1/λ^2。
- 幾何分布: 平均 1問、P(X = k) 1問、分散 1問。
- 指数分布: 平均や分散 1問、P(X > t) 1問（"exp(-2)" のように）。
誤答は 1/p と p の取り違え、(1−p)^k と (1−p)^{k−1} の取り違え、分散と標準偏差の取り違えから作る。
必ず word（ja・en・zh の文章と単位）を付けた文章題にする。word のない問題は不可。question は文章から立てた式。steps は各行が答えと等しい式の連なりにする（途中の量だけを書いた行は不可）。

Keep every `word.prompt` under 330 characters in each language (the English one is the longest; the validator rejects more than 400): state the data tersely and do not restate the formula in the prompt.
