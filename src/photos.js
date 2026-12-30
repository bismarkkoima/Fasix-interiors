import sharp from 'sharp';
import { randomBytes } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';

const WIDTHS = [800, 1800];
const path = (dir, file, w) => join(dir, 'media', `${file}-${w}.webp`);

// Re-encoding drops metadata (including GPS) and anything that is not really an image.
export async function addPhoto(db, dir, projectId, input, alt = '') {
  const file = randomBytes(12).toString('hex');
  const make = w => sharp(input, { limitInputPixels: 80e6 }).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 82 }).toFile(path(dir, file, w));
  const [, big] = await Promise.all(WIDTHS.map(make));
  const { n } = db.get('SELECT coalesce(max(position),0)+1 n FROM photos WHERE project_id=?', projectId);
  db.run('INSERT INTO photos(project_id,file,w,h,alt,position) VALUES(?,?,?,?,?,?)', projectId, file, big.width, big.height, alt, n);
}
export const removeFiles = (dir, photos) =>
  Promise.all(photos.flatMap(p => WIDTHS.map(w => rm(path(dir, p.file, w), { force: true }))));
