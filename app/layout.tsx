import type { Metadata } from 'next';
export const metadata: Metadata = {
  title:'Dukaan Qatar | Personalised gifts, prints and decor',
  description:'Design gifts, name jewellery, custom decor, UV prints and 3D-printed pieces in Qatar. Browse the collection and request one quote for your bag.',
  icons:{
    icon:[
      {url:'/favicon.ico?v=b20af550147b',type:'image/x-icon',sizes:'16x16 32x32 48x48'},
      {url:'/site/brand/dukaan-icon.svg?v=afcc3fbb02ee',type:'image/svg+xml',sizes:'any'},
    ],
    apple:{url:'/site/brand/dukaan-touch.png?v=8b5d7ca2a80a',sizes:'180x180'},
  },
};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
