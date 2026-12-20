--Halcyon Herald
Duel.LoadScript("halcyon.lua")
local s,id=GetID()
function s.initial_effect(c)
	--If you control no monsters, or a "Halcyon" monster: Special Summon this card from your hand
	Halcyon.AddSelfSummon(c,id,function(e,tp) return Duel.GetFieldGroupCount(tp,LOCATION_MZONE,0)==0 or Halcyon.ControlKnight(tp) end)
	--If Normal or Special Summoned: add 1 "Halcyon" monster from your Deck, except "Halcyon Herald"
	Halcyon.AddSummonTrigger(c,id,1,CATEGORY_TOHAND+CATEGORY_SEARCH,Halcyon.Locked(Halcyon.SearchTarget(s.thfilter)),Halcyon.SearchOperation(s.thfilter))
	--Used as material for a "Halcyon" Synchro/Xyz: Special Summon 1 Level 5 "Halcyon" monster from your Deck, except "Halcyon Herald"
	Halcyon.AddMaterialTrigger(c,id,2,CATEGORY_SPECIAL_SUMMON,Halcyon.Locked(Halcyon.SummonTarget(s.spfilter,LOCATION_DECK)),Halcyon.SummonOperation(s.spfilter,LOCATION_DECK))
end
s.listed_series={SET_HALCYON}
s.listed_names={id}
function s.thfilter(c)
	return c:IsSetCard(SET_HALCYON) and c:IsMonster() and not c:IsCode(id) and c:IsAbleToHand()
end
s.spfilter=Halcyon.Level5(id)
