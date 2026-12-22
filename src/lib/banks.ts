// Common Nigerian banks and their bank codes (the codes Flutterwave uses). Real mode can fetch the full live list later.
export const BANKS: { code: string; name: string }[] = [
  { code: "044", name: "Access Bank" }, { code: "050", name: "Ecobank Nigeria" }, { code: "070", name: "Fidelity Bank" },
  { code: "011", name: "First Bank of Nigeria" }, { code: "214", name: "First City Monument Bank (FCMB)" },
  { code: "058", name: "Guaranty Trust Bank (GTBank)" }, { code: "082", name: "Keystone Bank" }, { code: "076", name: "Polaris Bank" },
  { code: "221", name: "Stanbic IBTC Bank" }, { code: "232", name: "Sterling Bank" }, { code: "033", name: "United Bank for Africa (UBA)" },
  { code: "032", name: "Union Bank" }, { code: "035", name: "Wema Bank" }, { code: "057", name: "Zenith Bank" },
  { code: "50211", name: "Kuda Bank" }, { code: "999992", name: "OPay" }, { code: "999991", name: "PalmPay" }, { code: "50515", name: "Moniepoint" },
];
export const bankName = (code: string) => BANKS.find((b) => b.code === code)?.name ?? `Bank ${code}`;
