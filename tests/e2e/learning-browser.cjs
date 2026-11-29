/** Production-mode browser acceptance against a disposable, loopback-only candidate. */
const { chromium } = require(process.env.PW_MODULE);
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const origin = process.env.ORIGIN || 'http://localhost:3319';
const pin = process.env.APP_PIN;
if (!['localhost', '127.0.0.1'].includes(new URL(origin).hostname) || !pin) {
  throw new Error('Use an explicit disposable loopback candidate and configure APP_PIN.');
}
const attempts = '/api/learning/attempts';
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--disable-background-networking'] });
  try {
    const page = await browser.newPage();
    for (const path of [attempts, '/api/learning/exercises/linux.recall-listeners', '/api/learning/import', '/api/learning/lesson-progress', '/api/man/linux.ss']) {
      const r = await page.request.fetch(origin+path, {method: path.endsWith('lesson-progress')?'POST':'GET', headers: {cookie:'netdrill_session=invalid'}, maxRedirects:0});
      assert.equal(r.status(),401,path);
    }
    await page.goto(origin+'/');
    await page.waitForURL('**/login');
    await page.getByLabel('PASSWORD').fill(pin);
    await page.getByRole('button',{name:'Sign in'}).click();
    await page.waitForURL(origin+'/');
    console.log('Signed login; forged cookie rejected by every learning API family and dotted legacy manual');
    for (const width of [390,768,1440]) {
      await page.setViewportSize({width,height:900});
      for (const path of ['/','/learn/linux.socket-inspection','/reference','/practice','/review','/import']) {
        const response = await page.goto(origin+path);
        assert.equal(response.status(),200,path);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path);
      }
    }
    await page.getByRole('button',{name:/light/i}).click().catch(()=>page.getByRole('button',{name:/light/i}).first().click({timeout:3000}));
    await page.goto(origin+'/learn/linux.socket-inspection?example=linux.ss%3Aestablished');
    assert(await page.getByRole('heading',{name:/Socket Inspection/i}).first().isVisible());
    await page.getByRole('heading',{name:'Select existing connections on the service port'}).waitFor();
    await page.keyboard.press('Tab');
    assert(await page.evaluate(() => Boolean(document.activeElement?.matches(':focus-visible'))));
    console.log('Six routes load at 390, 768 and 1440 px without horizontal overflow; theme control and direct lesson navigation work');
    const exercise = (id,mode='practice') => origin+'/practice?exercise=linux.'+id+'&mode='+mode;
    const field = () => page.getByRole('textbox',{name:'Response'});
    const start = async (id,mode='practice') => {
      await page.goto(exercise(id,mode));
      await page.getByRole('button',{name:mode==='review'?'Start review':'Start practice'}).click();
      await field().waitFor();
    };
    const submit = async (value) => { await field().fill(value); await field().press('Control+Enter'); };
    const done = () => page.getByText('Attempt completed.',{exact:true}).waitFor();
    await start('practice-listeners','guided');
    assert(await page.getByRole('heading',{name:'Guided typing'}).isVisible());
    await field().fill('ss -ltn');
    await field().press('Enter');
    assert.equal(await field().inputValue(),'ss -ltn\n');
    await submit('ss -ltn'); await done();
    const blind = await page.request.get(origin+'/api/learning/exercises/linux.recall-listeners');
    assert.equal(blind.status(),200);
    const b = await blind.text();
    assert(!b.includes('ss -ltn') && !b.includes('ss -tln') && !b.includes('alternatives'));
    await start('recall-listeners');
    await page.route('**/api/learning/attempts', route=>route.fulfill({status:500,contentType:'application/json',body:'{"message":"Acceptance simulated save failure"}'}), {times:1});
    await submit('ss -tln');
    await page.getByRole('button',{name:'Retry save'}).waitFor();
    assert.equal(await field().inputValue(),'ss -tln');
    await page.getByRole('button',{name:'Retry save'}).click(); await done();
    await page.reload(); await done();
    await start('interpret-owner'); await submit('4242'); await done();
    await start('diagnose-loopback'); await submit('127.0.0.1');
    await page.getByText(/Identify the reported PID/).waitFor();
    await submit('PID 4242 is bound to loopback');
    await page.getByRole('button',{name:'Finish self-assessment'}).click(); await done();
    await start('recall-listen-flag'); await field().fill(':done'); await field().press('Enter'); await done();
    await page.setViewportSize({width:390,height:844});
    await start('recall-listen-flag'); await field().fill(':done'); await field().press('Enter'); await done();
    console.log('Guidance, multiline Enter, blind alternate, retry/reload, PID interpretation, scenario rubric and :done at both widths');
    await page.goto(origin+'/review');
    await page.getByRole('link',{name:/Start first review/}).first().click();
    await page.waitForURL("**/practice?**");
    const first = new URL(page.url()).searchParams.get('exercise');
    const pack = JSON.parse(await fs.readFile('content/v2/linux-networking.json','utf8'));
    const item = pack.exercises.find(x=>x.id===first);
    assert(item?.answer?.canonical,first);
    await page.getByRole('button',{name:'Start review'}).click(); await field().waitFor();
    const req = page.waitForRequest(r=>r.url().endsWith(attempts) && /"operation":"action"/.test(r.postData()||''));
    await submit(item.answer.canonical); await done();
    const sent = (await req).postDataJSON();
    const duplicate = await page.request.post(origin+attempts,{data:sent});
    assert.equal(duplicate.status(),200);
    assert.equal((await duplicate.json()).completed,true);
    await page.reload(); await done();
    await page.goto(origin+'/review');
    await page.getByText('No reviews due.',{exact:true}).waitFor();
    console.log('First-review enrollment, duplicate replay, reload and future schedule exclusion');
    const lesson = await page.request.post(origin+'/api/learning/lesson-progress',{data:{lessonId:'linux.socket-inspection',status:'completed'}});
    assert.equal(lesson.status(),200);
    await page.goto(origin+'/import');
    await page.getByLabel('Pack JSON').fill(JSON.stringify(pack));
    await page.getByRole('button',{name:'Preview import'}).click();
    await page.getByRole('button',{name:'Confirm import'}).waitFor();
    await page.getByRole('button',{name:'Confirm import'}).click();
    await page.getByText(/Import complete|Import saved|pack imported/i).first().waitFor();
    await page.goto(origin+'/learn/linux.socket-inspection');
    await page.getByText(/Lesson completed|Completed/i).last().waitFor();
    console.log('Reimport via dry-run/confirm retains completed lesson status');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
