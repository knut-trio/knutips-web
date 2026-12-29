// 잠깐 뜨는 안내. 어디서든 toast('문구') 로 부르고, components/Toast 가 보여 준다.
let listener: (message: string) => void = () => {};

export const onToast = (next: typeof listener) => { listener = next; };
export const toast = (message: string) => listener(message);
