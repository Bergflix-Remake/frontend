import type { Video } from '@/models/types';

export function seasonOf(video: Video): number | null {
  const season = video.season;
  return season != null && Number.isInteger(season) && season > 0
    ? season
    : null;
}
