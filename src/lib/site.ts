export const site = {
  name: 'zhw233',
  github: 'https://github.com/zhw-233',
  intro: ['随便写点小东西。', '最近在跟纳斯达克的订单簿较劲。'],
  home: { projects: 2, posts: 3 },
  comments: {
    repo: 'zhw-233/zhw-233.github.io',
    category: 'Comments',
    repoId: import.meta.env.PUBLIC_GISCUS_REPO_ID?.trim(),
    categoryId: import.meta.env.PUBLIC_GISCUS_CATEGORY_ID?.trim(),
  },
};

export function sitePath(path = '') {
  const base = import.meta.env.BASE_URL.replace(/\/+$/, '');
  return base + '/' + path.replace(/^\/+/, '');
}
