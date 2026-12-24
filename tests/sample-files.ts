import sharp from 'sharp';

/** Small invented files. */
export const pdf = (extra = '') =>
  Buffer.from(
    `%PDF-1.4\n1 0 obj\n<</Type/Catalog/Pages 2 0 R${extra}>>\nendobj\n2 0 obj\n<</Type/Pages/Kids[]/Count 0>>\nendobj\ntrailer\n<</Root 1 0 R>>\n%%EOF\n`,
  );
const picture = () =>
  sharp({ create: { width: 40, height: 30, channels: 3, background: '#2f2a7c' } });
export const png = () => picture().png().toBuffer();
/** Holds a made-up camera name, as a phone photo would. */
export const jpg = () =>
  picture()
    .withExif({ IFD0: { Make: 'SAMPLE CAMERA' } })
    .jpeg()
    .toBuffer();
/** The harmless test text that every scanner reports. In two parts, so scanners ignore this file. */
export const testVirus = [
  'X5O!P%@AP[4\\PZX54(P^)7CC)7}$',
  'EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*',
].join('');
export const program = Buffer.from('MZ\x90\x00 This program cannot be run in DOS mode.');
