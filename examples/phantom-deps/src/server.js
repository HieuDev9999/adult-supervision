import express from 'express';
import { z } from 'zod';
import { rateLimit } from 'express-smart-throttle';
import lodahs from 'lodahs';
import fs from 'node:fs';

const app = express();
app.use(rateLimit({ max: 100 }));
app.get('/', (req, res) => res.send(lodahs.escape(z.string().parse(req.query.name)) + fs.readdirSync('.').length));
app.listen(3000);
