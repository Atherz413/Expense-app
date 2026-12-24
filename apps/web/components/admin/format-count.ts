const COUNT = new Intl.NumberFormat('en-US');

/** จำนวน (ไม่ใช่เงิน) คั่นหลักพัน เช่น 3412 → "3,412" */
export const formatCount = (count: number) => COUNT.format(count);
