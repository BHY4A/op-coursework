/* Ведущий зажим сварочного кантователя, задание 3. Осевая координата
   отсчитывается от средней плоскости ведомой звёздочки к траверсе. */
(function(root) {
  'use strict';
  const C=root.DRWCORE, nf=C.fmtNum;
  function spec(R,code,formats={}) {
    const k=R.clamp.key;
    const details=[
      ['Вал приводной зажима',1,formats.val_zazhima || 'А1'],
      ['Звёздочка ведомая',1,formats.zvezdochka_vedomaya || 'А3'],
      ['Стойка зажима',1],['Втулка опоры',2],['Траверса зажима',1],['Губка зажима',2]
    ];
    return {file:'spec_zazhim.cdw',name:'Ведущий зажим кантователя',code:code+' 03.00.00',sections:[
      {title:'Документация',num:5,items:[{fmt:formats.zazhim_sb || 'А1',code:code+' 03.00.00 СБ',
        name:'Сборочный чертёж',noPos:true,pos:''}]},
      {title:'Детали',num:20,items:details.map(([name,qty,fmt],i)=>({
        code:code+' 03.00.0'+(i+1),name,qty,fmt:fmt || 'БЧ',pos:String(i+1)}))},
      {title:'Стандартные изделия',num:25,items:[
        {name:'Винт М10×35',qty:4,pos:'9'},
        {name:'Шпонка '+[k.b,k.h,k.l].join('×')+' ГОСТ 23360-78',qty:2,pos:'10'}
      ]}
    ]};
  }
  // При взгляде вдоль вала со стороны губок траверса закрывает стойку,
  // а стойка закрывает нижнюю часть диска. Дуги обрезаются по силуэту.
  function sheet(R,P,T,sp) {
    const g=R.clamp,ch=R.chn,f=root.DRWFRAME.frameLayout(R,P,T);
    const {d,D,hubL,hubD,bar,center,supportL,bossD,sleeveD,sleeveL,key,
      w,b,tb,hx,hy,h,j}=g;
    const H=f.tr+f.Hin+R.g.aw, r=ch.De2/2, step=ch.dd2/2;
    const rr=hubD/2, edge=hubL/2, boss=bossD/2, rs=sleeveD/2, ra=d/2;
    const sides=[-1,1], Half=(0.93*ch.chain.Bvn-0.15)/2;
    const items=sp.sections.flatMap(s=>s.items).filter(it=>it.pos);
    const rows=['shaft','star','stand','bushing','arm','jaw','screw','key'];
    const pos=id=>items[rows.indexOf(id)].pos;
    // Одинаковый масштаб продольного разреза, торцевого вида и подошвы.
    for(const fmt of C.fmts())for(const [k,scale] of C.scales(1)){
      if (scale.includes(',') || fmt==='A4') continue;
      const sh=new C.Sheet(fmt,true), {W,H:height}=sh;
      const low=Math.max(H,r), width=k*(bar+hubL+2*r);
      if (width+160>W || (r+low)*k+150>height || k<0.25) continue;
      const x0=0.25*(W-width)+edge*k, y0=height-((height-(r+low)*k-76)/2+r*k);
      const xf=W-0.19*(W-width)-r*k;
      const X=x=>x0+k*x,Y=y=>y0+k*y,F=x=>xf+k*x;
      const a=center-supportL/2,u=center+supportL/2;
      const point=(x,y)=>[X(x),Y(y)];
      const ln=(x,y,m,n,s=1)=>sh.line(...point(x,y),...point(m,n),s);
      function area(poly,angle,space=2.8) {
        const path=poly.map(p=>point(...p));
        sh.poly(path,1);
        if(angle)sh.hatch([path],{ang:angle,step:space});
      }
      const box=(x,y,m,n,ang,spacing)=>area([[x,y],[m,y],[m,n],[x,n]],ang,spacing);
      let start=0;
      const mark=id=>{start=C.markDrivePart(sh,start,id);};
      const call=(id,x,y,sx,sy,side='r')=>sh.posMark(x,y,sx,sy,[pos(id)],side,1,'cl-'+id);
      // В осевом разрезе вал, шпонки и крепёж не рассекаются.
      for(const sign of sides) {
        const bottom=sign<0 ? -ra : ra+key.t2;
        const web=step-(0.5025*ch.chain.d1+0.05)/Math.cos(0.165)-0.45*ch.chain.d1;
        const rim=Half, thin=0.66*rim;
        area([[-edge,bottom],[-edge,sign*rr],[-thin,sign*rr],[-thin,sign*web],
          [-rim,sign*web],[-rim,sign*(r-3)],[-rim+3,sign*r],[rim-3,sign*r],
          [rim,sign*(r-3)],[rim,sign*web],[thin,sign*web],[thin,sign*rr],
          [edge,sign*rr],[edge,bottom]],45);
        ln(-rim-5,sign*step,rim+5,sign*step,3);
      }
      mark('star');
      for(const s of sides) {
        box(bar-edge,s<0?-ra:ra+key.t2,bar+edge,s*rr,45);
        // Плоскость разреза проходит через ступицу, губки смещены от неё.
        ln(bar-g.t/2,s*rr,bar+g.t/2,s*rr);
      }
      mark('arm');
      const plate=-H+tb;
      area([[a,rs],[a,boss],[u,boss],[u,rs]],135,3.2);
      area([[a,-rs],[a,-boss],[center-b,-boss],[center-b,-H],
        [center+b,-H],[center+b,-boss],[u,-boss],[u,-rs]],135,3.2);
      ln(center-b,plate,center+b,plate,2);
      mark('stand');
      for(const s of sides)for(const x of [a,u-sleeveL])box(x,s*D/2,x+sleeveL,s*rs,45,1.7);
      mark('bushing');
      for(const x of [0,bar]) {
        ln(x-edge,-ra,x+edge,-ra);
        for(const s of sides) {
          ln(x+s*edge,-ra,x+s*edge,ra);
          ln(x+s*key.l/2,ra,x+s*edge,ra);
        }
      }
      box(edge,-D/2,bar-edge,D/2);
      mark('shaft');
      for(const x of [0,bar])box(x-key.l/2,ra-key.t1,x+key.l/2,ra-key.t1+key.h);
      mark('key');
      ln(-edge-10,0,bar+edge+12,0,3);
      ln(0,-r-8,0,r+8,3);
      ln(center,-H-8,center,boss+10,3);
      const B=Y(-low);
      sh.dimV(X(-Half),Y(-r),X(-Half),Y(r),X(-edge)-18,'⌀'+nf(2*r,1)+'*');
      sh.dimV(X(center+b),Y(-H),X(bar+edge),Y(0),X(bar+edge)+14,nf(H,3));
      sh.dimH(X(0),Y(-r),X(center),Y(-H),B-12,nf(center));
      sh.dimH(X(-edge),Y(-ra),X(bar+edge),Y(-ra),B-23,nf(bar+hubL)+'*');
      const ym=Y(boss)+36;
      call('star',X(0),Y(r*0.78),X(-edge)-2,Y(r*0.84),'l');
      call('key',X(0.25*key.l),Y(ra-key.t1+key.h/2),X(edge*0.85),ym,'l');
      call('bushing',X(a+sleeveL*0.6),Y((D+sleeveD)/4),X(a+sleeveL*0.57)+3,ym);
      call('shaft',X(center+supportL*0.14),Y(D/4),X(center+supportL*0.25),ym);
      call('stand',X(u-sleeveL*0.14),Y((sleeveD+bossD)/4),X(bar),ym);
      sh.viewArrow(X(bar+edge)+7,Y(rr)+7,180,'А');

      // Вид А. Окружности зубьев и делительная окружность прерываются
      // на участке, который в этой проекции закрывают стойка и подошва.
      start=sh.p.length;
      const cover=new root.DRWDRIVE.Raster(0.35);
      cover.rect(-D/2,plate,D/2,0);
      cover.rect(-w,-H,w,plate);
      for(const s of sides)cover.poly([[s*D/2,plate],[s*(hx-23),plate],[s*D/2,plate+80]]);
      const L=(x,y,m,n,st=1)=>sh.line(F(x),Y(y),F(m),Y(n),st);
      const arc=(rad,st)=>{
        let from=null;
        for(let i=0;i<=1440;i++) {
          const t=(i+0.5)*Math.PI/720;
          if(i<1440 && !cover.inside(rad*Math.cos(t),rad*Math.sin(t))) {
            if(from===null)from=i;
          } else if(from!==null) {
            sh.arc(xf,y0,k*rad,from/4,i/4,st);
            from=null;
          }
        }
      };
      arc(step,3);
      arc(step-ch.chain.d1,1);
      const tooth=[];
      const diff=2*Math.PI/ch.z2, foot=step-ch.chain.d1/2;
      for(let i=0;i<ch.z2;i++)for(const [angle,radius] of [[-0.26,foot+ch.t*0.15],[-0.14,foot+ch.t*0.04],
        [0,foot],[0.14,foot+ch.t*0.04],[0.26,foot+ch.t*0.15],[0.39,r],[0.61,r]]) {
        const t=(angle+i)*diff;
        tooth.push([radius*Math.cos(t),radius*Math.sin(t)]);
      }
      tooth.forEach((v,i)=>cover.clip(...v,...tooth[(i+1)%tooth.length]).forEach(q=>L(...q)));
      mark('star');
      sh.rect(F(-w),Y(-H),F(w),Y(plate));
      for(const s of sides) {
        const y=-Math.sqrt(boss**2-(D/2)**2);
        L(s*D/2,y,s*D/2,plate);
        L(s*D/2,plate+80,s*(hx-23),plate);
        for(const dx of [-9,9])L(s*hx+dx,-H,s*hx+dx,plate,4);
        L(s*hx,-H-6,s*hx,plate+6,3);
      }
      const beta=Math.asin(h/boss)*180/Math.PI;
      sh.arc(xf,y0,k*boss,beta,180-beta);
      sh.arc(xf,y0,k*boss,180+beta,360-beta);
      mark('stand');
      const tangent=Math.sqrt(rr*rr-h*h);
      for(const s of sides){
        const points=[[tangent,h],[0.58*j,h],[0.85*j,h],[j-6,h],[j,h-6],
          [j,-h+6],[j-6,-h],[0.85*j,-h],[0.58*j,-h],[tangent,-h]];
        sh.poly(points.map(([x,y])=>[F(s*x),Y(y)]),1,false);
      }
      sh.circle(xf,y0,rr*k);
      mark('arm');
      sh.circle(xf,y0,ra*k);
      mark('shaft');
      sh.rect(F(-key.b/2),Y(ra-key.t1),F(key.b/2),Y(ra-key.t1+key.h));
      mark('key');
      for(const s of sides)sh.rect(F(s*0.58*j),Y(-h),F(s*0.85*j),Y(h));
      mark('jaw');
      for(const s of sides)for(const y of [-h/2,h/2]){
        const mid=s*0.715*j, radius=17/Math.sqrt(3);
        sh.poly(Array.from({length:6},(_,i)=>[F(mid+radius*Math.cos(i*Math.PI/3)),Y(y+radius*Math.sin(i*Math.PI/3))]));
        sh.circle(F(mid),Y(y),k*7,2);
        L(mid-14,y,mid+14,y,3);L(mid,y-14,mid,y+14,3);
      }
      mark('screw');
      L(-r-10,0,r+10,0,3); L(0,-low-10,0,r+10,3);
      sh.title(xf,Y(r)+9,'А');
      sh.dimH(F(-j),Y(h-6),F(j),Y(h-6),Y(r)+24,nf(2*j)+'*');
      sh.dimH(F(-w),Y(-H),F(w),Y(-H),B-12,nf(2*w));
      const yl=Y(r)+6;
      call('arm',F(-0.49*j),Y(0.55*h),F(-r)+4,yl,'l');
      call('jaw',F(j*0.815),Y(0.7*h),F(r)-4,yl);
      call('screw',F(j*0.715),Y(h/2),F(r*0.61),yl);

      // Монтажный вид подошвы снизу в том же масштабе.
      const xb=X(center), yb=(B-25)/2;
      if(yb-k*b<26 || B-25-yb-k*b<17 || sh.stamp.x1-xb-w*k<148 || B<115)continue;
      start=sh.p.length;
      sh.rect(xb-w*k,yb-b*k,xb+w*k,yb+b*k);
      for(const x of [-hx,hx])for(const y of [-hy,hy]){
        const cx=xb+x*k,cy=yb+y*k;
        sh.circle(cx,cy,9*k);
        sh.line(cx-9*k-2,cy,cx+9*k+2,cy,3); sh.line(cx,cy-9*k-2,cx,cy+9*k+2,3);
      }
      mark('stand');
      sh.title(xb,yb+b*k+5,'Вид снизу');
      sh.dimH(xb-hx*k,yb-hy*k,xb+hx*k,yb-hy*k,yb-b*k-10,nf(2*hx));
      sh.dimV(xb+hx*k,yb-hy*k,xb+hx*k,yb+hy*k,xb+w*k+10,nf(2*hy));
      sh.dimV(xb+w*k,yb-b*k,xb+w*k,yb+b*k,xb+w*k+21,nf(2*b));
      sh.leader(xb-hx*k-9*k,yb+hy*k,xb-w*k-13,yb+b*k+4,'⌀18','4 отв.',{side:'l'});
      sh.notes(sh.stamp.x1+3,sh.stamp.y2+6,177,[
        '1. * Размеры для справок.',
        '2. Втулки установить соосно. Посадка вала во втулках ⌀'+D+'H7/f7.',
        '3. Посадки ступиц на вал ⌀'+d+'H7/k6. Шпонки установить без перекоса.',
        '4. Проверить свободное вращение вала в стойке.'
      ],{title:'Технические требования'});
      const nx=Math.max(xb+w*k+36,sh.stamp.x1-235);
      sh.notes(nx,19,sh.stamp.x1-nx-10,[
        '1. Частота вращения зажима '+nf(R.nOut,2)+' об/мин.',
        '2. Мощность на валу '+nf(P.Pout,2)+' кВт.',
        '3. Ведомая звёздочка имеет '+ch.z2+' зубьев. Шаг цепи '+nf(ch.t,3)+' мм.'
      ],{title:'Техническая характеристика'});
      return {id:'zazhim_sb',file:'zazhim_SB.cdw',name:sp.name+'\nСборочный чертёж',
        code:sp.code+' СБ',scale,fmt,landscape:true,material:'',mass:'',sh};
    }
    return null;
  }
  root.DRWCLAMP={spec,sheet};
})(window);
