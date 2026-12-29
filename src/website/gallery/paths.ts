export const galleryPath = '/gallery';
export const albumPath = ({ address }: { address: string }) => `${galleryPath}/${address}`;
export const countOf = ({ pictures }: { pictures: unknown[] }) =>
  pictures.length === 1 ? '1 photograph' : `${pictures.length} photographs`;
