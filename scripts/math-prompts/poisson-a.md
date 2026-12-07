ポアソン分布 Po(λ)。平均・分散はともに λ、P(X = k) = e^{-λ} λ^k / k!。
- 平均や分散を問う（「1時間あたり平均 3 件の問い合わせ…分散は」"3"）: 1問。
- P(X = k) を問う（λ = 2, k = 3: "exp(-2)*2^3/6"、答え 4*exp(-2)/3）: 3問。k = 0 を1問ふくめる。
- 二項分布 B(n, p) を np = λ のポアソン分布で近似する場面（n = 1000, p = 0.002）: 1問（P(X = 0) など）。
誤答は λ^k / k! の e を落とす、k! を落とす、分散を √λ にする、から作る。
必ず word（ja・en・zh の文章と単位）を付けた文章題にする。word のない問題は不可。question は文章から立てた式。steps は各行が答えと等しい式の連なりにする（途中の量だけを書いた行は不可）。

Keep every `word.prompt` under 330 characters in each language (the English one is the longest; the validator rejects more than 400): state the data tersely and do not restate the formula in the prompt.
