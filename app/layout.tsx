import type { Metadata } from 'next';
export const metadata: Metadata = {
  title:'Dukaan Qatar | Personalised gifts, prints and decor',
  description:'Design gifts, name jewellery, custom decor, UV prints and 3D-printed pieces in Qatar. Browse the collection and request one quote for your bag.',
  icons:{
    icon:[
      {url:'/favicon.ico?v=a364380e7fbe',type:'image/x-icon',sizes:'16x16 32x32 48x48'},
      {url:'/site/brand/dukaan-icon.svg?v=31006de74486',type:'image/svg+xml',sizes:'any'},
    ],
    apple:{url:'/site/brand/dukaan-touch.png?v=be8ffabfc52d',sizes:'180x180'},
  },
};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
