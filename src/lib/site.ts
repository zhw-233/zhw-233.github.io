export const site = {
  name: 'zhw233',
  github: 'https://github.com/zhw-233',
  intro: ['随便写点小东西'],
  home: { projects: 2, posts: 3 },
};

export function sitePath(path = '') {
  const base = import.meta.env.BASE_URL.replace(/\/+$/, '');
  return base + '/' + path.replace(/^\/+/, '');
}
