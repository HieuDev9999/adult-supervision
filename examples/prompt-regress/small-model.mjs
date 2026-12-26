// Stands in for a real model, so that this example runs offline.
import fs from 'node:fs';
const ask = fs.readFileSync(0, 'utf8').split('\n').pop();
if (/mugs/.test(ask)) console.log('```json\n{"item": "blue mug", "qty": 2}\n```');
else if (/eggs/.test(ask)) console.log('{"item": "eggs", "qty": "a dozen"}');
else console.log('We open at 9, but I can not take an order from that!');
