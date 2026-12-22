import type { Metadata } from 'next';
export const metadata: Metadata = {
  title:'Dukaan Qatar | Personalised gifts, prints and decor',
  description:'Explore custom 3D prints and gifts. Designed for you and printed to order in Qatar.',
  manifest:'/dukaan.webmanifest',
  icons:{
    icon:[
      {url:'/site/brand/dukaan-tab.png?v=6a19e7e9d92e',type:'image/png',sizes:'32x32'},
      {url:'/favicon.ico?v=f574f2dc3b89',type:'image/x-icon',sizes:'16x16 32x32 48x48'},
      {url:'/site/brand/dukaan-icon.svg?v=92745c5ae377',type:'image/svg+xml',sizes:'any'},
    ],
    apple:{url:'/site/brand/dukaan-touch.png?v=09f525a3d0c3',sizes:'180x180'},
  },
};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
