import { useLanguage } from "../i18n/LanguageContext";

export default function DemoDataNotice() {
  const { t } = useLanguage();

  return (
    <div
      role="status"
      className="mb-6 rounded-lg px-4 py-3 text-sm"
      style={{ backgroundColor: "#fdf3de", color: "#8a6413" }}
    >
      {t("common.demoDataNotice")}
    </div>
  );
}
