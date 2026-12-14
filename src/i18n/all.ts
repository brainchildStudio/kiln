// 사전을 번들에서 나누지 않는 곳(시험, Figma 패널)에서 둘 다 꽂는다
import { addDict } from './index'
import { en } from './en'
import { ko } from './ko'

addDict('en', en)
addDict('ko', ko)
