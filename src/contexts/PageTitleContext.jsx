import { createContext, useContext, useEffect, useState } from 'react';

const PageTitleContext = createContext({ title: '', setTitle: () => {} });

export function PageTitleProvider({ children }) {
  const [title, setTitle] = useState('');
  return (
    <PageTitleContext.Provider value={{ title, setTitle }}>
      {children}
    </PageTitleContext.Provider>
  );
}

export function usePageTitle(title) {
  const { setTitle } = useContext(PageTitleContext);
  useEffect(() => {
    // A falsy title is fully inert — no set AND no clear-on-unmount — so an
    // embedded consumer (e.g. the in-project Tasks tab) never clobbers the
    // host page's title.
    if (!title) return undefined;
    setTitle(title);
    return () => setTitle('');
  }, [title, setTitle]);
}

export function useCurrentPageTitle() {
  return useContext(PageTitleContext).title;
}
