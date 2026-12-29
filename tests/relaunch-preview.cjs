const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const base = process.env.RELAUNCH_TEST_URL || 'http://127.0.0.1:4177';
const screenshots = process.env.RELAUNCH_EVIDENCE_DIR || '/tmp/relaunch-evidence';
const failures = [];
const checks = [];
function check(name, predicate) {
  assert.ok(predicate, name);
  checks.push(name);
}

(async()=>{
  fs.mkdirSync(screenshots,{recursive:true});
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_PATH || undefined, args:['--no-sandbox']});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:1040},deviceScaleFactor:1});
    const apiCalls = [];
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== new URL(base).origin) return route.abort();
      if (url.pathname.startsWith('/api/')) { apiCalls.push(url.pathname); return route.abort(); }
      return route.continue();
    });
    page.on('pageerror', error => failures.push(error.message));
    await page.goto(base,{waitUntil:'networkidle'});
    await page.evaluate(()=>document.fonts.ready);
    check('Preview title', (await page.title()).includes('Tu siguiente paso'));
    check('Unique H1',await page.locator('h1').count()===1);
    check('Hero text',(await page.locator('h1').innerText()).includes('Tu futuro sí se construye'));
    check('Brand asset renders',await page.locator('.htf-wordmark img').evaluate(img=>img.complete && img.naturalWidth>0));
    check('Avoids hardcoded employment claims',!(await page.locator('body').innerText()).match(/95%|50\+|200K\+|\$999|garantía de contratación|pago diferido/i));
    check('No checkout promotions',await page.getByText('Unirme al Programa Premium',{exact:true}).count()===0);
    check('Student portal is explicitly in review',await page.getByText('Plataforma de alumnos en revisión',{exact:true}).isVisible());
    check('Hero CTA internal route',await page.getByRole('link',{name:'Haz tu diagnóstico gratis'}).getAttribute('href')==='#diagnostico');
    await page.screenshot({path:path.join(screenshots,'hackea-hero-desktop.png'),animations:'disabled'});
    await page.getByRole('link',{name:'Haz tu diagnóstico gratis'}).click();
    check('CTA goes to diagnosis',new URL(page.url()).hash==='#diagnostico');
    const generate = page.getByRole('button',{name:'Generar mi plan'});
    check('Cannot generate without route', !(await generate.isEnabled()));
    const routes = [['CV y LinkedIn','Un CV de una página'],['Portafolio y proyectos','Un repositorio con README'],['Entrevistas','Una presentación grabada']];
    for (const [name,evidence] of routes) {
      for (const budget of ['2 horas','4 horas','6 horas']) {
        await page.getByRole('radio',{name:new RegExp(name)}).check();
        await page.getByRole('radio',{name:budget,exact:true}).check();
        await generate.click();
        const result = page.locator('.htf-result');
        check(name+' / '+budget+' heading',(await result.getByRole('heading',{level:3}).innerText()).includes(name));
        check(name+' / '+budget+' duration',(await result.innerText()).toLowerCase().includes(budget+' esta semana'));
        check(name+' / '+budget+' 3 steps',await result.locator('ol li').count()===3);
        check(name+' / '+budget+' deliverable',(await result.innerText()).includes(evidence));
        check(name+' / '+budget+' result focused',await page.evaluate(()=>document.activeElement.id==='resultado-titulo'));
        await result.getByRole('button',{name:'Elegir otra ruta'}).click();
        check(name+' / '+budget+' reset',await result.count()===0 && !(await generate.isEnabled()));
      }
    }
    check('No API calls or personal data submit',apiCalls.length===0);
    check('No browser storage for diagnostic',await page.evaluate(()=>localStorage.length===0 && sessionStorage.length===0));
    check('No page errors',failures.length===0);
    // Verify layout widths and links.
    for (const width of [320,390,768,1024,1440]) {
      await page.setViewportSize({width,height:900});
      await page.goto(base,{waitUntil:'networkidle'});
      check('No horizontal overflow '+width,await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
      check('Hero visible '+width,await page.getByRole('heading',{level:1}).isVisible());
      check('All local anchors resolve '+width,await page.locator('.htf-relaunch a[href^="#"]').evaluateAll(as=>as.every(a=>!!document.querySelector(a.getAttribute('href')))));
      if(width===390){
        await page.screenshot({path:path.join(screenshots,'hackea-hero-mobile.png'),animations:'disabled'});
        await page.getByRole('button',{name:'Abrir menú'}).click();
        check('Mobile navigation expands',await page.getByRole('navigation',{name:'Navegación principal'}).isVisible());
        await page.getByRole('navigation',{name:'Navegación principal'}).getByRole('link',{name:'Diagnóstico gratis'}).click();
        check('Mobile navigation closes after choosing anchor',await page.getByRole('button',{name:'Abrir menú'}).getAttribute('aria-expanded')==='false');
        await page.getByRole('radio',{name:/Portafolio y proyectos/}).check();
        await page.getByRole('radio',{name:'4 horas',exact:true}).check();
        await generate.click();
        await page.locator('.htf-result').scrollIntoViewIfNeeded();
        await page.locator('.htf-result').screenshot({path:path.join(screenshots,'hackea-diagnostico-mobile.png'),animations:'disabled'});
      }
    }
    check('No requests to API after layouts',apiCalls.length===0);
    check('No page errors across layouts',failures.length===0);
    await page.setViewportSize({width:1440,height:1040});
    await page.goto(base,{waitUntil:'networkidle'});
    check('No signup/payment entry',await page.getByRole('button',{name:/crear cuenta|registrarse|premium|acceso a alumnos/i}).count()===0);
    await page.getByRole('button',{name:'Abrir demo guiada'}).click();
    check('Coach is explicitly demo',await page.getByRole('dialog').getByText('Respuestas predefinidas, no IA conectada').isVisible());
    await page.getByRole('button',{name:/Simula una pregunta de JavaScript/}).click();
    await page.getByText(/Event Loop en JavaScript/).waitFor({state:'visible'});
    check('Coach local example response',await page.getByText(/Event Loop en JavaScript/).isVisible());
    await page.getByRole('button',{name:'Cerrar demo'}).click();
    check('Demo closes',await page.getByRole('dialog').count()===0);
    check('No API calls from public app',apiCalls.length===0);
    check('No page errors after demo',failures.length===0);
  } finally {
    await browser.close();
    fs.writeFileSync(path.join(screenshots,'qa-checks.json'), JSON.stringify({checks, failures, totalPassed:checks.length},null,2));
    console.log(JSON.stringify({totalPassed:checks.length,checks,failures},null,2));
  }
})().catch(error=>{ console.error(error);process.exitCode=1; });
