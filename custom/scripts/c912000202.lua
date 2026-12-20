--Halcyon Squire
Duel.LoadScript("halcyon.lua")
local s,id=GetID()
function s.initial_effect(c)
	--If you control a "Halcyon" monster: Special Summon this card from your hand
	Halcyon.AddSelfSummon(c,id,function(e,tp) return Halcyon.ControlKnight(tp) end)
	--If Normal or Special Summoned: Special Summon 1 Level 5 "Halcyon" monster from your hand or Deck, except "Halcyon Squire"
	Halcyon.AddSummonTrigger(c,id,1,CATEGORY_SPECIAL_SUMMON,Halcyon.Locked(Halcyon.SummonTarget(s.spfilter,LOCATION_HAND|LOCATION_DECK)),Halcyon.SummonOperation(s.spfilter,LOCATION_HAND|LOCATION_DECK))
	--Used as material for a "Halcyon" Synchro/Xyz: Special Summon 1 Level 5 "Halcyon" monster from your GY, except "Halcyon Squire"
	Halcyon.AddMaterialTrigger(c,id,2,CATEGORY_SPECIAL_SUMMON,Halcyon.Locked(Halcyon.SummonTarget(s.spfilter,LOCATION_GRAVE)),Halcyon.SummonOperation(s.spfilter,LOCATION_GRAVE))
end
s.listed_series={SET_HALCYON}
s.listed_names={id}
s.spfilter=Halcyon.Level5(id)
