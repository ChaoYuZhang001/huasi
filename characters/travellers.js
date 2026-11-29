export const travellers={
 lu:['m','陆青','中山装'],zhou:['m','周衡','勘水员'],xu:['m','许舟','渡工'],cheng:['m','程砚','书客'],
 lin:['f','林澄','学生裙'],song:['f','宋禾','采茶人'],shen:['f','沈霁','账房'],gu:['f','顾遥','信使']
};

export function travellerStyle(style,gender){
 return typeof style==='string'&&Object.hasOwn(travellers,style)&&travellers[style][0]===gender?style:undefined;
}
