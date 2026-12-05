// 종이를 어떻게 보일까. 정하지 않으면(미리보기) 재단한 모습 + 그림자, 가이드를 켜면 재단선·안전 영역 선.
//   bleed: PDF 용. 재단 여백까지 펴서 그린다(그림자·선 없음).  crop: PNG 용. 재단한 크기(w x h)만 그린다.
import { createContext } from "react";

export const SheetMode = createContext<"bleed" | "crop" | undefined>(undefined);
