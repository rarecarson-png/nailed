import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {initial} from '../lib/storage.js'
import {validateConfig} from '../lib/rules.js'
import {encodePortrait} from '../lib/portrait.js'

const asUpload=bytes=>'data:image/jpeg;base64,'+bytes.toString('base64')
const image=(width,height)=>sharp({create:{width,height,channels:3,background:'#fff3f6'}})

test('A cropped portrait is served as a bounded WebP with no original metadata',async()=>{
 const photo=await image(900,900).withMetadata().jpeg().toBuffer()
 const result=await sharp(await encodePortrait(asUpload(photo))).metadata()
 assert.equal(result.width,800)
 assert.equal(result.height,800)
 assert.equal(result.format,'webp')
 assert.equal(result.exif,undefined)
})
test('Portrait uploads reject invalid photos, oversized data, and non-square crops',async()=>{
 for(const bad of ['data:image/svg+xml,<svg/>','data:image/jpeg;base64,/9j/'+('a'.repeat(1500000)),asUpload(Buffer.from([255,216,255])),asUpload(await image(100,200).jpeg().toBuffer())]){
   await assert.rejects(encodePortrait(bad),{status:400})
 }
})
test('A normal settings change cannot replace or accidentally discard the published portrait',()=>{
 const db=initial(),draft=structuredClone(db.config)
 draft.about.portrait='not-an-image'
 assert.equal(validateConfig(draft,db.config,[]).about.portrait,undefined)
 const older=structuredClone(db.config)
 db.config.about.portrait='a'.repeat(32)
 older.about.bio='My new bio'
 assert.equal(validateConfig(older,db.config,[]).about.portrait,db.config.about.portrait)
})
