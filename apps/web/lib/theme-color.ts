/**
 * สีของแถบสถานะและจอเปิดแอป: manifest และ meta theme-color อ่านตัวแปร CSS ไม่ได้
 * เป็นที่เดียวนอก globals.css ที่มี hex ได้ (design-system 7 #10) มี test เทียบให้ตรงกัน
 */
export const THEME_COLOR = {
  /** navy-950: Home และ manifest */
  dark: '#0a1128',
  /** paper: หน้าอื่นทั้งหมด */
  light: '#fefcfb',
};
