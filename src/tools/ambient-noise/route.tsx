import AmbientNoise from "./ambient-noise";
import PublicHead from "../../components/public-head";
import { useLocale, useTranslations } from "use-intl";

export default function Page() {
  const t = useTranslations("App");
  const locale = useLocale();
  return <><PublicHead locale={locale} path="/ambient-noise" title={`${t("ambientNoise.title")} | PAIBOT.app`} description={t("ambientNoise.description")} /><AmbientNoise /></>;
}
