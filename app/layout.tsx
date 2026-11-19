import type { Metadata } from 'next';
export const metadata: Metadata = {title:'The Studio Qatar',description:'Creative, digital and production services in Qatar.'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
