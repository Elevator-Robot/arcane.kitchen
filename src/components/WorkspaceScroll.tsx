import { useLayoutEffect, useRef, type ReactNode } from 'react';

type Props = {
  isBuild: boolean;
  withEditorNavigation?: boolean;
  pageKey: string;
  children: ReactNode;
};

export default function WorkspaceScroll({
  isBuild,
  withEditorNavigation = false,
  pageKey,
  children,
}: Props) {
  const frameRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (frameRef.current) frameRef.current.scrollTop = 0;
  }, [pageKey]);

  return (
    <div
      ref={frameRef}
      className="ak-workspace-scroll relative min-h-0 flex-1 overflow-y-auto"
    >
      <div
        className={`ak-page-rail ak-workspace relative gap-6 ${
          isBuild
            ? `ak-workspace-build block lg:grid lg:items-start ${
                withEditorNavigation
                  ? 'lg:grid-cols-[160px_minmax(0,1fr)] xl:grid-cols-[160px_minmax(0,1.4fr)_minmax(0,0.9fr)]'
                  : 'lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.9fr)]'
              }`
            : 'block'
        }`}
      >
        {children}
      </div>
    </div>
  );
}
