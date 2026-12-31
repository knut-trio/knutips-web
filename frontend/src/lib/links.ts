export const asset = (path: string) => `${import.meta.env.BASE_URL}assets/${path}`;
export const categoryUrl = (id: string) => `/category.html?id=${id}`;
export const tipUrl = (id: string) => `/tip.html?id=${id}`;
export const stampUrl = (id: string) => `/quest.html?stamp=${id}`;
export const gameUrl = (id: string) => `/quest.html?game=${id}`;
