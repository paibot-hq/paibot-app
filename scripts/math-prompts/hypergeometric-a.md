超幾何分布（非復元抽出）。N 個中 当たり M 個から n 個取り出すときの当たりの個数 X: P(X = k) = C(M, k) C(N−M, n−k) / C(N, n)、平均 nM/N。
- 確率 P(X = k) を問う（"C(4, 2)*C(6, 1)/C(10, 3)"）: 3問。
- 平均 nM/N を問う: 1問。
- 復元抽出（二項分布）との違い: 同じ場面で二項分布だと考えた平均と比べ、平均は等しいことを確かめる問題を1問（答えは数値）。
C(n, k) の記法を使う。答えは既約分数。誤答は復元抽出として二項分布で計算する、分母の組合せを間違える、から作る。
必ず word（ja・en・zh の文章と単位）を付けた文章題にする。word のない問題は不可。question は文章から立てた式。steps は各行が答えと等しい式の連なりにする（途中の量だけを書いた行は不可）。

Keep every `word.prompt` under 330 characters in each language (the English one is the longest; the validator rejects more than 400): state the data tersely and do not restate the formula in the prompt.
