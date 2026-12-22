import { renderArchDemo } from './demos/arch';
import { renderEvalStatsDemo } from './demos/eval-stats';
import { renderInfoLinalgDemo } from './demos/info-linalg';
import { renderMlDemo } from './demos/ml';
import { renderNnDemo } from './demos/nn';
import { DemoLangContext } from './demos/shared';
import { useLang } from './lesson-demos/lang';

// The demos made before the two-layer lessons, one per item ('unit/item', ./demos/*.tsx). A lesson's step shows one as
// "site:unit/item" (./lesson-demos/index.tsx); an item without a lesson shows its own under the topics.
export function renderSiteDemo(key: string) {
  return (
    renderInfoLinalgDemo(key) ??
    renderArchDemo(key) ??
    renderNnDemo(key) ??
    renderEvalStatsDemo(key) ??
    renderMlDemo(key)
  );
}

export default function AiDsDemo({ unit, item }: { unit: string; item: string }) {
  return <DemoLangContext.Provider value={useLang()}>{renderSiteDemo(`${unit}/${item}`)}</DemoLangContext.Provider>;
}
