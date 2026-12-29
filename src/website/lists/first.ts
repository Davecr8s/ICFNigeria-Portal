import { ownPicture } from '../pictures/own';
import { ownPieces } from './pieces';
import { firstPiece } from './registry';
import { albumOf, articleOf } from './views';

// The articles and albums of the project, as pages show them until somebody publishes something else.
export const firstArticles = () =>
  ownPieces('article').map((id) => articleOf(id, firstPiece(id), ownPicture));
export const firstAlbums = () =>
  ownPieces('album').map((id) => albumOf(id, firstPiece(id), ownPicture));
