export const site = {
  name: 'zhw233',
  github: 'https://github.com/zhw-233',
  description: 'zhw233 的个人项目相关。',
};

export function sitePath(path = '') {
  const base = import.meta.env.BASE_URL.replace(/\/+$/, '');
  return base + '/' + path.replace(/^\/+/, '');
}
