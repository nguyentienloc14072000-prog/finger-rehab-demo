import {fingerNames,handNames} from './api.js';

export const activities={sky:'Sky Journey',garden:'Healing Garden',harvest:'Fruit Harvest',assessment:'Đánh giá lực'};
export const sources={manual:'Điều khiển tay mô phỏng',simulator:'Bộ mô phỏng',esp32:'Thiết bị ESP32',replay:'Phát lại'};
export const statuses={completed:'Hoàn thành',interrupted:'Gián đoạn',active:'Đang thực hiện',closing:'Đang lưu'};
export const position=(hand,finger)=>[handNames[hand],fingerNames[finger]].filter(Boolean).join(' · ')||'Chưa xác nhận';
export const number=n=>Number.isFinite(n)?n.toLocaleString('vi-VN',{maximumFractionDigits:2}):'—';
export const stamp=ms=>new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'}).format(ms);
