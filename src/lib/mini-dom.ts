// A small page for the JavaScript lessons (src/tools/programming), kept in memory: the learner's code runs in a worker, where there is
// no document, so it gets this one, made from the lesson's HTML. It has what the lessons teach, under the names a browser uses
// (querySelector, textContent, classList, addEventListener ...), so the same code works on a real page. The page that shows it draws
// `view()` and sends back what the visitor does (`act`); the judge compares `look()`. Runs in Node too (the tests).

export interface ViewElement { key: number; tag: string; attrs: Record<string, string>; style: Record<string, string>; value?: string; checked?: boolean; children: ViewNode[] }
export type ViewNode = string | ViewElement;
// What a visitor does: an element by its key (the page) or by a selector (the judge).
export type PageAct =
  | { type: "click"; at: number | string }
  | { type: "input"; at: number | string; value: string }
  | { type: "check"; at: number | string; value: boolean }
  | { type: "key"; at: number | string; value: string };

const VOID = new Set(["br", "hr", "img", "input"]);
const ENDS_ITSELF = new Set(["li", "option", "p", "td", "th", "tr"]);
const FIELDS = new Set(["input", "textarea", "select"]);
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: "\u00a0" };
const unescape = (text: string) => text.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => ENTITIES[name]);
const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const kebab = (name: string) => name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);
const camel = (name: string) => name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

type Handler = ((event: PageEvent) => unknown) | { handleEvent(event: PageEvent): unknown };
type Child = PageElement | PageText;

// An event as the code sees it.
export class PageEvent {
  readonly type: string;
  readonly key: string | undefined;
  target: PageElement | null = null;
  currentTarget: PageNode | null = null;
  defaultPrevented = false;
  #stopped = false;
  constructor(type: string, options: { key?: string } = {}) { this.type = type; this.key = options.key; }
  preventDefault() { this.defaultPrevented = true; }
  stopPropagation() { this.#stopped = true; }
  get stopped() { return this.#stopped; }
}

// What querySelectorAll gives: like a browser's, not an array (no map or filter).
export class NodeList {
  readonly length!: number;
  [index: number]: PageElement;
  constructor(list: PageElement[]) {
    list.forEach((element, at) => { this[at] = element; });
    Object.defineProperty(this, "length", { value: list.length });
  }
  item(at: number) { return this[at] ?? null; }
  forEach(run: (element: PageElement, at: number) => void) { for (let at = 0; at < this.length; at++) run(this[at], at); }
  *[Symbol.iterator]() { for (let at = 0; at < this.length; at++) yield this[at]; }
}

export class PageText {
  parent: PageNode | null = null;
  text: string;
  constructor(text: string) { this.text = text; }
  get textContent() { return this.text; }
}

abstract class PageNode {
  #listeners: { type: string; run: Handler; once: boolean }[] = [];
  abstract readonly page: PageDocument;
  addEventListener(type: string, run: Handler, options?: { once?: boolean } | boolean) {
    if (typeof run !== "function" && typeof run?.handleEvent !== "function") {
      // A browser says nothing when null or undefined is given, which is what `addEventListener("click", f())` does.
      if (run === null || run === undefined) return;
      throw new TypeError("Failed to execute 'addEventListener' on 'EventTarget': parameter 2 is not of type 'Object'.");
    }
    if (!this.#listeners.some(entry => entry.type === type && entry.run === run)) this.#listeners.push({ type, run, once: typeof options === "object" && options.once === true });
  }
  removeEventListener(type: string, run: Handler) { this.#listeners = this.#listeners.filter(entry => entry.type !== type || entry.run !== run); }
  hear(event: PageEvent) {
    event.currentTarget = this;
    for (const entry of this.#listeners.filter(one => one.type === event.type)) {
      if (entry.once) this.removeEventListener(entry.type, entry.run);
      // One listener's error does not keep the others from running, nor stop the page.
      try {
        const given = typeof entry.run === "function" ? entry.run.call(this, event) : entry.run.handleEvent(event);
        if (given instanceof Promise) given.catch(error => this.page.report(error));
      } catch (error) { this.page.report(error); }
    }
  }
}

export class PageElement extends PageNode {
  #page: PageDocument;
  #tag: string;
  #attrs = new Map<string, string>();
  #children: Child[] = [];
  #parent: PageElement | null = null;
  #value: string | null = null;
  #checked: boolean | null = null;
  #own = new Map<string, Handler>();
  readonly #key: number;

  constructor(page: PageDocument, tag: string) { super(); this.#page = page; this.#tag = tag.toLowerCase(); this.#key = page.nextKey(); }
  get page() { return this.#page; }
  get key() { return this.#key; }
  get nodes(): readonly Child[] { return this.#children; }

  get tagName() { return this.#tag.toUpperCase(); }
  get parentElement(): PageElement | null { return this.#parent === this.#page.root ? null : this.#parent; }
  get parentNode() { return this.#parent; }
  get children() { return new NodeList(this.#children.filter(child => child instanceof PageElement)); }
  get childElementCount() { return this.children.length; }
  get firstElementChild() { return this.children[0] ?? null; }
  get lastElementChild() { const { children } = this; return children[children.length - 1] ?? null; }

  get textContent(): string { return this.#children.map(child => child.textContent).join(""); }
  set textContent(value: unknown) { this.#empty(); if (value !== null && value !== "") this.#add(new PageText(String(value)), this.#children.length); this.#page.changed(); }
  get innerText(): string { return this.textContent; }
  set innerText(value: unknown) { this.textContent = value; }
  get innerHTML(): string { return this.#children.map(child => child instanceof PageElement ? child.outerHTML : escape(child.text)).join(""); }
  set innerHTML(value: unknown) { this.#empty(); for (const child of parse(this.#page, String(value ?? ""))) this.#add(child, this.#children.length); this.#page.changed(); }
  get outerHTML(): string {
    const attrs = [...this.#attrs].map(([name, value]) => value === "" ? ` ${name}` : ` ${name}="${escape(value).replace(/"/g, "&quot;")}"`).join("");
    return VOID.has(this.#tag) ? `<${this.#tag}${attrs}>` : `<${this.#tag}${attrs}>${this.innerHTML}</${this.#tag}>`;
  }

  getAttribute(name: string) { return this.#attrs.get(name.toLowerCase()) ?? null; }
  hasAttribute(name: string) { return this.#attrs.has(name.toLowerCase()); }
  setAttribute(name: string, value: unknown) { this.#attrs.set(name.toLowerCase(), String(value)); this.#page.changed(); }
  removeAttribute(name: string) { this.#attrs.delete(name.toLowerCase()); this.#page.changed(); }
  toggleAttribute(name: string, on = !this.hasAttribute(name)) { if (on) this.setAttribute(name, ""); else this.removeAttribute(name); return on; }

  get id(): string { return this.getAttribute("id") ?? ""; }
  set id(value: unknown) { this.setAttribute("id", value); }
  get className(): string { return this.getAttribute("class") ?? ""; }
  set className(value: unknown) { this.setAttribute("class", value); }
  get type(): string { return this.getAttribute("type") ?? (this.#tag === "input" ? "text" : ""); }
  set type(value: unknown) { this.setAttribute("type", value); }
  get placeholder(): string { return this.getAttribute("placeholder") ?? ""; }
  set placeholder(value: unknown) { this.setAttribute("placeholder", value); }
  get hidden(): boolean { return this.hasAttribute("hidden"); }
  set hidden(on: unknown) { this.toggleAttribute("hidden", Boolean(on)); }
  get disabled(): boolean { return this.hasAttribute("disabled"); }
  set disabled(on: unknown) { this.toggleAttribute("disabled", Boolean(on)); }

  get value(): string {
    if (this.#tag === "select") { const options = [...this.querySelectorAll("option")]; return this.#value ?? (options.find(option => option.hasAttribute("selected")) ?? options[0])?.value ?? ""; }
    if (this.#tag === "option") return this.getAttribute("value") ?? this.textContent;
    return this.#value ?? this.getAttribute("value") ?? (this.#tag === "textarea" ? this.textContent : "");
  }
  set value(value: unknown) { if (FIELDS.has(this.#tag)) this.#value = String(value ?? ""); else this.setAttribute("value", value); this.#page.changed(); }
  get checked(): boolean { return this.#checked ?? this.hasAttribute("checked"); }
  set checked(on: unknown) { this.#checked = Boolean(on); this.#page.changed(); }

  get classList() {
    const names = () => this.className.split(/\s+/).filter(Boolean);
    const set = (list: string[]) => { this.className = list.join(" "); };
    const good = (name: string) => { if (/\s/.test(name) || name === "") throw new SyntaxError(`The token provided ('${name}') is not a class name.`); return name; };
    return {
      add: (...more: string[]) => set([...new Set([...names(), ...more.map(good)])]),
      remove: (...less: string[]) => set(names().filter(name => !less.includes(name))),
      toggle: (name: string, on = !names().includes(good(name))) => { set(on ? [...new Set([...names(), name])] : names().filter(one => one !== name)); return on; },
      contains: (name: string) => names().includes(name),
      get length() { return names().length; },
    };
  }
  get dataset(): Record<string, string | undefined> {
    return new Proxy({}, {
      get: (_, name) => typeof name === "string" ? this.getAttribute(`data-${kebab(name)}`) ?? undefined : undefined,
      set: (_, name, value) => { this.setAttribute(`data-${kebab(String(name))}`, value); return true; },
      has: (_, name) => this.hasAttribute(`data-${kebab(String(name))}`),
    });
  }
  styles(): Record<string, string> {
    return Object.fromEntries((this.getAttribute("style") ?? "").split(";").map(rule => rule.split(/:(.*)/s)).filter(([name, value]) => name.trim() && value?.trim()).map(([name, value]) => [camel(name.trim()), value.trim()]));
  }
  get style(): Record<string, string> {
    return new Proxy({}, {
      get: (_, name) => typeof name === "string" ? this.styles()[camel(name)] ?? "" : undefined,
      set: (_, name, value) => {
        const rules = { ...this.styles(), [camel(String(name))]: String(value ?? "") };
        this.setAttribute("style", Object.entries(rules).filter(([, text]) => text !== "").map(([key, text]) => `${kebab(key)}: ${text}`).join("; "));
        return true;
      },
    });
  }

  #empty() { for (const child of this.#children) { if (child instanceof PageElement) child.#parent = null; else child.parent = null; } this.#children = []; }
  #add(child: Child, at: number) {
    if (child instanceof PageElement) {
      for (let up: PageElement | null = this; up; up = up.#parent) if (up === child) throw new Error("The new child element contains the parent.");
      child.#parent = this;
    } else child.parent = this;
    this.#children.splice(at, 0, child);
  }
  #insert(items: unknown[], at: number) {
    for (const item of items) {
      const child = item instanceof PageElement || item instanceof PageText ? item : new PageText(String(item));
      if (child instanceof PageElement && child.#parent) {
        // Moving one: where it goes counts without it.
        if (child.#parent === this && this.#children.indexOf(child) < at) at--;
        child.remove();
      }
      this.#add(child, at++);
    }
    this.#page.changed();
  }
  append(...items: unknown[]) { this.#insert(items, this.#children.length); }
  prepend(...items: unknown[]) { this.#insert(items, 0); }
  appendChild(child: unknown) {
    if (!(child instanceof PageElement || child instanceof PageText)) throw new TypeError("Failed to execute 'appendChild' on 'Node': parameter 1 is not of type 'Node'.");
    this.#insert([child], this.#children.length);
    return child;
  }
  before(...items: unknown[]) { const parent = this.#parent; if (parent) parent.#insert(items, parent.#children.indexOf(this)); }
  after(...items: unknown[]) { const parent = this.#parent; if (parent) parent.#insert(items, parent.#children.indexOf(this) + 1); }
  replaceChildren(...items: unknown[]) { this.#empty(); this.#insert(items, 0); }
  removeChild(child: PageElement) { child.remove(); return child; }
  remove() {
    if (!this.#parent) return;
    this.#parent.#children = this.#parent.#children.filter(child => child !== this);
    this.#parent = null;
    this.#page.changed();
  }

  *all(): Generator<PageElement> { for (const child of this.#children) if (child instanceof PageElement) { yield child; yield* child.all(); } }
  matches(selector: string): boolean { return parseSelector(selector).some(chain => fits(this, chain)); }
  closest(selector: string): PageElement | null { for (let up: PageElement | null = this; up && up !== this.#page.root; up = up.#parent) if (up.matches(selector)) return up; return null; }
  contains(other: PageElement | null) { for (let up = other; up; up = up.#parent) if (up === this) return true; return false; }
  querySelector(selector: string): PageElement | null { const chains = parseSelector(selector); for (const one of this.all()) if (chains.some(chain => fits(one, chain))) return one; return null; }
  querySelectorAll(selector: string) { const chains = parseSelector(selector); return new NodeList([...this.all()].filter(one => chains.some(chain => fits(one, chain)))); }

  dispatchEvent(event: PageEvent) {
    event.target = this;
    const path: PageNode[] = [];
    for (let up: PageElement | null = this; up && up !== this.#page.root; up = up.#parent) path.push(up);
    for (const node of [...path, this.#page]) {
      if (node instanceof PageElement) { const own = node.#own.get(event.type); if (own) { event.currentTarget = node; try { const given = (own as (event: PageEvent) => unknown).call(node, event); if (given instanceof Promise) given.catch(error => this.#page.report(error)); } catch (error) { this.#page.report(error); } } }
      node.hear(event);
      if (event.stopped) break;
    }
    return !event.defaultPrevented;
  }
  // element.onclick = ... and its like.
  get onclick() { return this.#own.get("click") ?? null; }
  set onclick(run: Handler | null) { this.#set("click", run); }
  get oninput() { return this.#own.get("input") ?? null; }
  set oninput(run: Handler | null) { this.#set("input", run); }
  get onchange() { return this.#own.get("change") ?? null; }
  set onchange(run: Handler | null) { this.#set("change", run); }
  #set(type: string, run: Handler | null) { if (typeof run === "function") this.#own.set(type, run); else this.#own.delete(type); }

  click() {
    if (this.disabled) return;
    if (this.#tag === "input" && this.type === "checkbox") this.checked = !this.checked;
    this.dispatchEvent(new PageEvent("click"));
    if (this.#tag === "input" && this.type === "checkbox") { this.dispatchEvent(new PageEvent("input")); this.dispatchEvent(new PageEvent("change")); }
  }
  focus() { /* nothing to show */ }
  blur() { /* nothing to show */ }
  scrollIntoView() { /* nothing to show */ }

  view(): ViewElement {
    const attrs = Object.fromEntries([...this.#attrs].filter(([name]) => name !== "style"));
    const checkbox = this.#tag === "input" && this.type === "checkbox";
    return {
      key: this.#key, tag: this.#tag, attrs, style: this.styles(),
      ...(FIELDS.has(this.#tag) && !checkbox && { value: this.value }), ...(checkbox && { checked: this.checked }),
      children: this.#children.map(child => child instanceof PageElement ? child.view() : child.text),
    };
  }
  // What a visitor would notice, one line an element: used to compare two pages, and shown when they differ.
  look(indent = ""): string[] {
    const shown = ["class", "disabled", "hidden", "placeholder", "style", "type"].flatMap(name => {
      const value = this.getAttribute(name);
      if (value === null || (name === "class" && !value.trim()) || (name === "style" && !value.trim())) return [];
      if (name === "class") return [`class="${[...new Set(value.split(/\s+/).filter(Boolean))].sort().join(" ")}"`];
      if (name === "style") return [`style="${Object.entries(this.styles()).sort().map(([key, text]) => `${kebab(key)}: ${text}`).join("; ")}"`];
      return [name === "disabled" || name === "hidden" ? name : `${name}="${value}"`];
    });
    const checkbox = this.#tag === "input" && this.type === "checkbox";
    if (checkbox && this.checked) shown.push("checked");
    if (FIELDS.has(this.#tag) && !checkbox) shown.push(`value="${this.value}"`);
    const open = `<${[this.#tag, ...shown].join(" ")}>`;
    if (VOID.has(this.#tag) || this.#tag === "textarea") return [indent + open];
    // Text beside text is one piece; what lies between tags for layout only is nothing.
    const parts: (string | PageElement)[] = [];
    for (const child of this.#children) {
      if (child instanceof PageElement) parts.push(child);
      else if (typeof parts.at(-1) === "string") parts[parts.length - 1] += child.text;
      else parts.push(child.text);
    }
    const kept = parts.map(part => typeof part === "string" ? escape(part.replace(/\s+/g, " ").trim()) : part).filter(part => part !== "");
    if (kept.every(part => typeof part === "string")) return [`${indent}${open}${kept.join("")}</${this.#tag}>`];
    return [indent + open, ...kept.flatMap(part => typeof part === "string" ? [`${indent}  ${part}`] : part.look(`${indent}  `)), `${indent}</${this.#tag}>`];
  }
}

export class PageDocument extends PageNode {
  #keys = 0;
  #changed: () => void;
  readonly #root: PageElement;
  readonly #body: PageElement;
  title = "";
  report: (error: unknown) => void;
  constructor(html: string, { changed = () => {}, report = () => {} }: { changed?: () => void; report?: (error: unknown) => void } = {}) {
    super();
    this.#changed = () => {};
    this.report = report;
    this.#root = new PageElement(this, "html");
    this.#body = new PageElement(this, "body");
    this.#root.append(this.#body);
    this.#body.innerHTML = html;
    this.#changed = changed;
  }
  get page() { return this; }
  get root() { return this.#root; }
  get body() { return this.#body; }
  nextKey() { return ++this.#keys; }
  changed() { this.#changed(); }
  querySelector(selector: string) { return this.#root.querySelector(selector); }
  querySelectorAll(selector: string) { return this.#root.querySelectorAll(selector); }
  getElementById(id: string) { for (const one of this.#root.all()) if (one.id === id) return one; return null; }
  createElement(tag: string) {
    if (!/^[a-z][a-z0-9-]*$/i.test(tag)) throw new Error(`Failed to execute 'createElement' on 'Document': The tag name provided ('${tag}') is not a valid name.`);
    return new PageElement(this, tag);
  }
  createTextNode(text: string) { return new PageText(String(text)); }
  view() { return this.#body.view().children; }
  look() { return this.#body.nodes.flatMap(node => node instanceof PageElement ? node.look() : node.text.trim() ? [node.text.replace(/\s+/g, " ").trim()] : []).join("\n"); }
  // Does what a visitor did; false when there is no such element (or it cannot be used).
  act(act: PageAct): boolean {
    const element = typeof act.at === "string" ? this.querySelector(act.at) : [...this.#root.all()].find(one => one.key === act.at);
    if (!element || element.disabled) return false;
    if (act.type === "click") element.click();
    else if (act.type === "check") { if (element.checked !== act.value) element.click(); }
    else if (act.type === "input") {
      element.value = act.value;
      element.dispatchEvent(new PageEvent("input"));
      element.dispatchEvent(new PageEvent("change"));
    } else element.dispatchEvent(new PageEvent("keydown", { key: act.value }));
    return true;
  }
}

// The lessons' HTML and what innerHTML is given: tags, attributes and text; a tag left open closes with its parent.
function parse(page: PageDocument, html: string): Child[] {
  const top = new PageElement(page, "template");
  const open: PageElement[] = [top];
  const pattern = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|[^<]+|</g;
  for (const [text, close, tag, attrs, self] of html.matchAll(pattern)) {
    // A list item (option, cell ...) that is not closed ends where the next one begins.
    if (tag && ENDS_ITSELF.has(tag.toLowerCase()) && open.length > 1 && open.at(-1)!.tagName === tag.toUpperCase()) open.pop();
    const parent = open.at(-1)!;
    if (close) { const at = open.findLastIndex(one => one.tagName === close.toUpperCase()); if (at > 0) open.length = at; }
    else if (tag) {
      const element = new PageElement(page, tag);
      for (const [, name, , double, single, bare] of (attrs ?? "").matchAll(/([^\s=]+)(\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+)))?/g)) element.setAttribute(name, unescape(double ?? single ?? bare ?? ""));
      parent.append(element);
      if (!VOID.has(tag.toLowerCase()) && !self) open.push(element);
    } else if (!text.startsWith("<!--")) parent.append(new PageText(unescape(text)));
  }
  const children = [...top.nodes];
  top.replaceChildren();
  return children;
}

// Selectors: tag, #id, .class, [name], [name="value"], :checked, :disabled, :first-child, :last-child, joined by spaces, > and commas.
type Simple = { test: (element: PageElement) => boolean };
type Chain = { parts: Simple[]; joined: (" " | ">")[] };
const cache = new Map<string, Chain[]>();
function parseSelector(selector: string): Chain[] {
  const kept = cache.get(selector);
  if (kept) return kept;
  const bad = () => new SyntaxError(`Failed to execute 'querySelector': '${selector}' is not a valid selector.`);
  if (typeof selector !== "string" || !selector.trim()) throw bad();
  const chains = selector.split(",").map(text => {
    const chain: Chain = { parts: [], joined: [] };
    let rest = text.trim(), join: " " | ">" | null = null;
    if (!rest) throw bad();
    while (rest) {
      const compound = /^(?:\*|[a-zA-Z][\w-]*|[#.][\w\u0080-\uffff-]+|\[[^\]]+\]|:[a-z-]+)+/.exec(rest)?.[0];
      if (!compound) throw bad();
      const tests: Simple["test"][] = [];
      for (const [piece] of compound.matchAll(/\*|[#.][\w\u0080-\uffff-]+|\[[^\]]+\]|:[a-z-]+|[a-zA-Z][\w-]*/g)) {
        if (piece === "*") continue;
        if (piece[0] === "#") tests.push(element => element.id === piece.slice(1));
        else if (piece[0] === ".") tests.push(element => element.classList.contains(piece.slice(1)));
        else if (piece[0] === "[") {
          const [, name, , value] = /^\[\s*([\w-]+)\s*(=\s*["']?([^"'\]]*)["']?\s*)?\]$/.exec(piece) ?? [];
          if (!name) throw bad();
          tests.push(element => value === undefined ? element.hasAttribute(name) : element.getAttribute(name) === value);
        } else if (piece === ":checked") tests.push(element => element.checked);
        else if (piece === ":disabled") tests.push(element => element.disabled);
        else if (piece === ":first-child") tests.push(element => (element.parentNode as PageElement | null)?.firstElementChild === element);
        else if (piece === ":last-child") tests.push(element => (element.parentNode as PageElement | null)?.lastElementChild === element);
        else if (piece[0] === ":") throw bad();
        else tests.push(element => element.tagName === piece.toUpperCase());
      }
      if (join) chain.joined.push(join);
      chain.parts.push({ test: element => tests.every(test => test(element)) });
      rest = rest.slice(compound.length);
      const between = /^\s*>\s*|^\s+/.exec(rest)?.[0];
      if (!between) { if (rest) throw bad(); break; }
      join = between.includes(">") ? ">" : " ";
      rest = rest.slice(between.length);
      if (!rest) throw bad();
    }
    return chain;
  });
  cache.set(selector, chains);
  return chains;
}
function fits(element: PageElement, { parts, joined }: Chain, at = parts.length - 1): boolean {
  if (!parts[at].test(element)) return false;
  if (at === 0) return true;
  for (let up = element.parentNode; up; up = up.parentNode) {
    if (fits(up, { parts, joined }, at - 1)) return true;
    if (joined[at - 1] === ">") return false;
  }
  return false;
}
