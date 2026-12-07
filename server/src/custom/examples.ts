/** 两个现成例子：一个指向本机演示接口，一个是网易云自建接口的空表。 */

import type { CustomSourceConfig } from '../../../shared/types';

export function demoHttpExample(selfBase: string): CustomSourceConfig {
  const baseUrl = selfBase.replace(/\/$/, '');
  return {
    id: 'c-demohttp',
    name: '演示接口示例',
    enabled: true,
    baseUrl,
    headers: {},
    search: {
      method: 'GET',
      path: '/api/open/demo/search?keyword={keyword}&page={page}',
      listPath: 'list',
      idPath: 'id',
      titlePath: 'title',
      artistPath: 'artist',
      albumPath: 'album',
      durationPath: 'durationMs',
      durationUnit: 'ms',
      coverPath: 'cover',
    },
    getPlayUrl: {
      method: 'GET',
      path: '/api/open/demo/play?id={id}',
      urlPath: 'url',
    },
    getLyric: {
      method: 'GET',
      path: '/api/open/demo/lyric?id={id}',
      lyricPath: 'lrc',
    },
    getCover: {
      method: 'GET',
      path: '/api/open/demo/cover-info?id={id}',
      coverPath: 'cover',
    },
    getPlaylist: {
      method: 'GET',
      path: '/api/open/demo/playlist?id={id}',
      namePath: 'name',
      listPath: 'list',
      idPath: 'id',
      titlePath: 'title',
      artistPath: 'artist',
      albumPath: 'album',
      durationPath: 'durationMs',
      durationUnit: 'ms',
    },
  };
}

export function neteaseTemplate(): CustomSourceConfig {
  return {
    id: 'c-neteaseapi',
    name: '网易云自建接口模板',
    enabled: false,
    baseUrl: 'http://127.0.0.1:3000',
    headers: {},
    search: {
      method: 'GET',
      path: '/search?keywords={keyword}&type=1&limit=20',
      listPath: 'result.songs',
      idPath: 'id',
      titlePath: 'name',
      artistPath: 'artists.0.name',
      albumPath: 'album.name',
      durationPath: 'duration',
      durationUnit: 'ms',
    },
    getPlayUrl: {
      method: 'GET',
      path: '/song/url?id={id}',
      urlPath: 'data.0.url',
    },
    getLyric: {
      method: 'GET',
      path: '/lyric?id={id}',
      lyricPath: 'lrc.lyric',
    },
    getCover: {
      method: 'GET',
      path: '/song/detail?ids={id}',
      coverPath: 'songs.0.al.picUrl',
    },
    getPlaylist: {
      method: 'GET',
      path: '/playlist/detail?id={id}',
      namePath: 'playlist.name',
      listPath: 'playlist.tracks',
      idPath: 'id',
      titlePath: 'name',
      artistPath: 'ar.0.name',
      albumPath: 'al.name',
      durationPath: 'dt',
      durationUnit: 'ms',
    },
  };
}
