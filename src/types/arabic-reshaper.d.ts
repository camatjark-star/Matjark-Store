declare module "arabic-reshaper" {
  const arabicReshaper: { convertArabic(value: string): string; convertArabicBack(value: string): string };
  export default arabicReshaper;
}
