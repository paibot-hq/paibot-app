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

// As Chrome, Firefox and Safari word them.
const JAVASCRIPT: [RegExp, string | ((m: RegExpMatchArray) => string)][] = [
  [/ReferenceError: Cannot access '?(\S+?)'? before initialization|ReferenceError: can't access lexical declaration '(\S+)' before/, m => `${m[1] ?? m[2]} を、作る行より前で使っています。const や let の行を先に書いてください。`],
  [/ReferenceError: (?:Can't find variable: )?(\S+?)(?: is not defined|$| \()/m, m => /^(True|False|None)$/.test(m[1]) ? `JavaScript では ${{ True: 'true', False: 'false', None: 'null' }[m[1]]} と書きます。`
    : `${m[1]} という名前がまだありません。つづり（大文字と小文字も区別します）が合っているか、const か let で作ってあるか、文字のつもりなら " " で囲んであるかを見てください。`],
  [/TypeError: (?:Assignment to constant variable|invalid assignment to const|Attempted to assign to readonly)/, 'const で作った名前には、新しい値を入れ直せません。変えたい名前は let で作ります。'],
  [/TypeError: Cannot (?:read|set) propert\S+ of (null|undefined) \((?:reading|setting) '(.+?)'\)/, m => m[1] === 'null' ? `null（何もない）の ${m[2]} を使おうとしています。querySelector で探した要素が見つかっていないのかもしれません。# や . と、名前のつづりを見てください。`
    : `undefined（何もない）の ${m[2]} を使おうとしています。その手前の値が入っているか、console.log で見てください。`],
  [/TypeError: .*(?:is (null|undefined)|(null|undefined) is not an object)/, m => `${m[1] ?? m[2]}（何もない）の中身を使おうとしています。その手前の値が入っているか、console.log で見てください。`],
  [/TypeError: (\S+) is not a function/, m => `${m[1].replace(/\.$/, '')} は関数ではないので、( ) で呼び出せません。つづりか、同じ名前を別のものに使っていないかを見てください。`],
  [/TypeError: (.+) is not iterable/, m => `${m[1]} は順番に取り出せる値（配列など）ではありません。オブジェクトなら Object.entries( ) を使います。`],
  [/TypeError: Class constructor .* cannot be invoked without 'new'|class constructors must be invoked with 'new'/, 'クラスから実物を作るときは、前に new をつけます。'],
  [/TypeError: .*The first argument must be a function/, 'setTimeout や setInterval には、( ) をつけずに関数そのものを渡します。'],
  [/TypeError: Reduce of empty array with no initial value/, '空の配列を reduce でまとめようとしています。2つ目に、はじめの値を渡してください。'],
  [/TypeError: Failed to fetch/, 'つながりませんでした。この練習で使える住所は /api/ で始まるものだけです。'],
  [/ReferenceError: Must call super|SyntaxError: 'super' keyword/, 'extends したクラスの constructor では、this を使う前に super( ) を呼びます。'],
  [/SyntaxError: .*(?:JSON|is not valid JSON)/, 'JSON として読めない文字です。名前と文字が " " で囲まれているか、最後に余分なカンマがないか見てください。'],
  [/SyntaxError: .*not a valid selector/, 'querySelector に渡す書き方が正しくありません。id なら "#名前"、class なら ".名前" です。'],
  [/SyntaxError: Identifier '(.+)' has already been declared|SyntaxError: redeclaration of \w+ (\S+)|Cannot declare .* twice: '(.+)'/, m => `${m[1] ?? m[2] ?? m[3]} という名前はもう作ってあります。入れ直すだけなら、const や let をつけずに書きます。`],
  [/SyntaxError: Missing initializer in const/, 'const は、作るときに値も入れます。あとで入れるなら let を使います。'],
  [/SyntaxError: (?:Invalid or unexpected token|illegal character)/, '使えない文字があります。全角の記号や空白、閉じていない " がないか見てください。'],
  [/SyntaxError: (?:Unterminated template|'' literal not terminated|unterminated string)/i, '文字を囲む記号が閉じられていません。'],
  [/SyntaxError: (?:missing \) after argument list)/, '( ) が閉じられていないか、中の値と値のあいだの , が抜けています。'],
  [/SyntaxError: (?:Unexpected end of input|expected expression, got end|Unexpected end of script)|SyntaxError: Unexpected token '\)'$|missing } /m, '{ } や ( ) の数が合っていないようです。開いた記号が全部閉じられているか、数えてみてください。'],
  [/SyntaxError: (?:await is only valid|Unexpected reserved word)/, 'await は、async をつけた関数の中で使います。'],
  [/SyntaxError: (?:Unexpected (?:token|identifier|string|number|strict|keyword)[^\n]*)/, 'JavaScript の書き方になっていないところがあります。この行と、1つ前の行の記号（かっこ、"、,）を見てください。'],
  [/SyntaxError/, 'JavaScript の書き方になっていないところがあります。記号の閉じ忘れや、書きまちがいがないか見てください。'],
  [/RangeError: Maximum call stack|InternalError: too much recursion/, '関数が自分を呼び続けて止まりません。止まる条件を見てください。'],
  [/RangeError: Invalid array length/, '配列の長さに、使えない数を渡しています。'],
  [/Stopped: it did not end/, '終わらないので止めました。もう一度動かすときは「実行」を押してください。'],
];
// The compiler's messages by their number (they come in Japanese); JavaScript's for what goes wrong while it runs.
const TYPESCRIPT: [RegExp, string | ((m: RegExpMatchArray) => string)][] = [
  [/TS(?:2304|2552):/, 'その名前がまだありません。つづりが合っているか、使う前に作ってあるかを見てください。'],
  [/TS2322:|TS2820:/, '入れようとした値の型が、書いてある型と合っていません。値を直すか、型のほうを直します。'],
  [/TS2345:/, '関数に渡した値の型が、受け取る側の型と合っていません。'],
  [/TS2554:|TS2555:/, '関数に渡す値の数が合っていません。省略してよい引数なら、名前のあとに ? をつけます。'],
  [/TS2339:|TS2551:/, 'その型には、その名前のものがありません。つづりか、「どれか」の型を先に絞り込んだかを見てください。'],
  [/TS(?:18047|18048|18049|2531|2532|2533):/, '「ないかもしれない」値を、そのまま使っています。if で確かめるか、?. や ?? を使います。'],
  [/TS(?:18046|2571):/, 'unknown（まだ何か分からない）の値です。typeof などで確かめてから使います。'],
  [/TS7006:|TS7031:/, '引数の型が分かりません。名前のあとに : をつけて型を書きます。'],
  [/TS7053:/, 'その名前で中身を取り出せるとは限りません。名前のほうの型を keyof などで絞ります。'],
  [/TS7034:|TS7005:/, '空の配列だけでは、何を入れるのか分かりません。: string[] のように型を書きます。'],
  [/TS2540:/, 'readonly（読むだけ）のものを変えようとしています。'],
  [/TS2588:/, 'const で作った名前には、新しい値を入れ直せません。'],
  [/TS2741:|TS2739:|TS2740:/, '必要な名前が足りません。型に書いてあるものを全部入れるか、なくてよいものには ? をつけます。'],
  [/TS2353:|TS2561:/, '型に書いていない名前が入っています。つづりを見てください。'],
  [/TS2366:|TS2355:|TS7030:/, '値を返さずに終わる道があります。どの場合でも return するように書きます。'],
  [/TS2367:/, 'この2つは型が重ならないので、比べても必ず同じ結果になります。つづりや型を見てください。'],
  [/TS(?:2362|2363|2365):/, 'この型の値どうしでは計算できません。数になっているか見てください。'],
  [/TS2420:|TS2416:/, 'クラスが、約束した形（interface）のとおりになっていません。'],
  [/TS2344:/, '型の引数が、extends で書いた条件に合っていません。'],
  [/TS2451:|TS2300:/, '同じ名前を2回作っています。'],
  [/TS2454:/, '値を入れる前に使っています。'],
  [/TS1\d{3}:/, '書き方がまちがっているところがあります。この行と、1つ前の行の記号（かっこ、"、,）を見てください。'],
];

const TABLES = { python: PYTHON, sql: SQL, javascript: JAVASCRIPT, typescript: [...TYPESCRIPT, ...JAVASCRIPT] };

export function explainError(course: CourseId, text: string): string | null {
  for (const [pattern, words] of TABLES[course]) {
    const match = text.match(pattern);
    if (match) return typeof words === 'string' ? words : words(match);
  }
  return null;
}
