--Halcyon Sentinel
Duel.LoadScript("halcyon.lua")
local s,id=GetID()
function s.initial_effect(c)
	--During your opponent's turn (Quick Effect): Special Summon this card from your hand, then you can Xyz Summon 1 "Halcyon" Xyz Monster
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetCategory(CATEGORY_SPECIAL_SUMMON)
	e1:SetType(EFFECT_TYPE_QUICK_O)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetRange(LOCATION_HAND)
	e1:SetHintTiming(0,TIMING_MAIN_END|TIMINGS_CHECK_MONSTER_E)
	e1:SetCountLimit(1,{id,0})
	e1:SetCondition(function(e,tp) return Duel.IsTurnPlayer(1-tp) and Halcyon.ControlKnight(tp) end)
	e1:SetTarget(Halcyon.SelfSummonTarget)
	e1:SetOperation(s.spop)
	c:RegisterEffect(e1)
	--Used as material for a "Halcyon" Synchro/Xyz: add 1 "Halcyon" monster from your GY to your hand, except "Halcyon Sentinel"
	Halcyon.AddMaterialTrigger(c,id,1,CATEGORY_TOHAND,Halcyon.SearchTarget(s.thfilter,LOCATION_GRAVE),Halcyon.SearchOperation(s.thfilter,LOCATION_GRAVE))
end
s.listed_series={SET_HALCYON}
s.listed_names={id}
function s.spop(e,tp)
	local c=e:GetHandler()
	if c:IsRelateToEffect(e) and Duel.SpecialSummon(c,0,tp,tp,false,false,POS_FACEUP)>0 then
		Halcyon.XyzSummon(tp,nil,true,id,2)
	end
end
function s.thfilter(c)
	return c:IsSetCard(SET_HALCYON) and c:IsMonster() and not c:IsCode(id) and c:IsAbleToHand()
end
