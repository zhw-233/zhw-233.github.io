const repository = 'zhw-233/zhw-233.github.io';

export const site = {
  name: 'zhw233',
  repository,
  github: 'https://github.com/zhw-233',
  avatar: 'favicon.png',
  illustration: {
    path: 'media/desk.webp', width: 900, height: 600,
    alt: '蓝发猫耳少女在用电脑，旁边睡着一只白猫',
  },
  intro: ['随便写点小东西。', '最近在跟纳斯达克的订单簿较劲。'],
  home: { projects: 2, posts: 3 },
  comments: {
    repo: repository,
    category: 'Comments',
    repoId: import.meta.env.PUBLIC_GISCUS_REPO_ID?.trim(),
    categoryId: import.meta.env.PUBLIC_GISCUS_CATEGORY_ID?.trim(),
  },
};

export function sitePath(path = '') {
  const base = import.meta.env.BASE_URL.replace(/\/+$/, '');
  return base + '/' + path.replace(/^\/+/, '');
}
