import FujiView from "./fuji-view";
import PublicHead from "../../components/public-head";
import { useLocale, useTranslations } from "use-intl";

export default function Page() {
  const t = useTranslations("App");
  const locale = useLocale();
  return <><PublicHead locale={locale} path="/fuji" title={`${t("fuji.title")} | PAIBOT.app`} description={t("fuji.description")} /><FujiView /></>;
}
