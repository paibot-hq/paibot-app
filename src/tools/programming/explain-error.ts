import type { CourseId } from './catalog';

// What an error message means, in plain Japanese, for the ones a beginner meets; null for the rest (the message itself is always shown).
const PYTHON: [RegExp, string | ((m: RegExpMatchArray) => string)][] = [
  [/NameError: name '(\w+)' is not defined/, m => /^(true|false|none)$/.test(m[1]) ? `Python では先頭を大文字にして ${m[1][0].toUpperCase()}${m[1].slice(1)} と書きます。`
    : `${m[1]} という名前がまだありません。つづりが合っているか、使う前に = で作ってあるか、文字のつもりなら " " で囲んであるかを見てください。`],
  [/UnboundLocalError/, '関数の中で、値を入れる前にその名前を使っています。先に = で値を入れてください。'],
  [/invalid non-printable character|invalid character '(.)'/, '全角の文字か、見えない文字がまざっています。記号や空白を半角で打ち直してください。'],
  [/IndentationError: expected an indented block/, ': で終わる行の次は、半角スペース4つ下げて書きます。'],
  [/IndentationError|TabError/, '行の頭の空白がそろっていません。同じまとまりの行は、同じ数だけ下げてください。'],
  [/SyntaxError: '(.)' was never closed/, m => `${m[1]} が閉じられていません。対になる記号を足してください。`],
  [/SyntaxError: unterminated (?:f-)?string/, '文字を囲む " が閉じられていません。'],
  [/SyntaxError: expected ':'/, '行の終わりに : がいります。'],
  [/SyntaxError: .*Maybe you meant '=='/, '比べるときは = ではなく == を使います。'],
  [/SyntaxError: cannot assign to/, '= の左には、値を入れる名前だけを書きます。'],
  [/SyntaxError/, 'Python の書き方になっていないところがあります。この行と、1つ前の行の記号（ かっこ、"、: ）を見てください。'],
  [/TypeError: can only concatenate str|TypeError: unsupported operand type\(s\) for \+.*'(?:int|float)' and 'str'/, '文字と数は + でつなげません。文字にするなら str( )、数にするなら int( ) で変換します。f文字列を使う手もあります。'],
  [/TypeError: unsupported operand type\(s\) .*'NoneType'/, '計算に None（何もない）がまざっています。return を書き忘れた関数の結果を使っていませんか？'],
  [/TypeError: '(?:str|int|float)' object cannot be interpreted as an integer/, 'ここには整数がいります。int( ) で変換できます。'],
  [/TypeError: '(\w+)' object is not callable/, m => `${m[1]} の値のあとに ( ) がついています。同じ名前を変数に使って、関数を上書きしていませんか？`],
  [/TypeError: .*missing (\d+) required positional argument/, m => `関数に渡す値が ${m[1]}個足りません。`],
  [/TypeError: .*takes (\d+) positional arguments? but (\d+)/, m => `関数に渡す値の数が合いません。受け取れるのは${m[1]}個、渡したのは${m[2]}個です（クラスのメソッドなら self の書き忘れかもしれません）。`],
  [/TypeError: unsupported operand/, 'この組み合わせでは計算できません。数のつもりの値が文字やリストになっていないか見てください。'],
  [/ValueError: invalid literal for int\(\)/, '数として読めない文字を int( ) に渡しています。'],
  [/ValueError: matmul/, '行列の積では、左の列の数と右の行の数がそろっている必要があります。shape を表示して確かめてください。'],
  [/ValueError: operands could not be broadcast/, '形の合わない配列どうしを計算しています。shape を表示して確かめてください。'],
  [/IndexError/, 'リストの長さをこえた番号を使っています。番号は 0 から始まり、最後は「長さ − 1」です。'],
  [/KeyError: (.+)/, m => `${m[1]} というキー（列の名前）はありません。つづりを見てください。`],
  [/ZeroDivisionError/, '0 で割っています。割る数が 0 になる場合を先に分けてください。'],
  [/AttributeError: '(\w+)' object has no attribute '(\w+)'/, m => `${m[1]} には ${m[2]} という名前のものがありません。つづりか、値の種類（型）を見てください。`],
  [/ModuleNotFoundError/, 'その部品が見つかりません。つづりを見てください。numpy や pandas なら、通信がつながっているかも確かめてください。'],
  [/RecursionError/, '関数が自分を呼び続けて止まりません。止まる条件を見てください。'],
  [/AssertionError/, 'assert の条件が成り立っていません。'],
];
const SQL: [RegExp, string | ((m: RegExpMatchArray) => string)][] = [
  [/no such column: (\S+)/, m => `${m[1]} という列はありません。つづりか、FROM の表が合っているかを見てください。文字なら ' ' で囲みます。`],
  [/no such table: (\S+)/, m => `${m[1]} という表はありません。上の「使う表」で名前を確かめてください。`],
  [/no such function: (\S+)/, m => `${m[1]} という関数はありません。つづりを見てください。`],
  [/ambiguous column name: (\S+)/, m => `${m[1]} は両方の表にあります。「表の名前.${m[1]}」のように、どちらの表かを書いてください。`],
  [/unrecognized token/, "使えない文字があります。' の閉じ忘れか、全角の記号がないか見てください。"],
  [/near "(.+?)": syntax error/, m => `「${m[1]}」のあたりの書き方がまちがっています。その直前に抜けや余分なカンマがないか見てください。`],
  [/incomplete input/, '文が途中で終わっています。かっこの閉じ忘れや、続きの書き忘れがないか見てください。'],
  [/misuse of aggregate/, 'SUM や COUNT は WHERE の中では使えません。まとめたあとの条件は HAVING に書きます。'],
  [/do not have the same number of result columns/, '上下につなぐ表の、列の数がちがいます。'],
  [/NOT NULL constraint failed/, '空にできない列に値が入っていません。'],
  [/UNIQUE constraint failed/, '同じ番号の行がもうあります。'],
];

export function explainError(course: CourseId, text: string): string | null {
  for (const [pattern, words] of course === 'python' ? PYTHON : SQL) {
    const match = text.match(pattern);
    if (match) return typeof words === 'string' ? words : words(match);
  }
  return null;
}
