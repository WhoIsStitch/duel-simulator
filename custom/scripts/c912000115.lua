--Boogie Down Change Partners
Duel.LoadScript("boogie.lua")
local s,id=GetID()
function s.initial_effect(c)
	--Tribute 1 "Boogie Down" monster you control or 1 Boogie Token your opponent controls; Special Summon a "Boogie Down" monster of a new card type
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetCategory(CATEGORY_SPECIAL_SUMMON)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetHintTiming(0,TIMINGS_CHECK_MONSTER|TIMING_MAIN_END)
	e1:SetCountLimit(1,id,EFFECT_COUNT_CODE_OATH)
	e1:SetCost(s.cost)
	e1:SetTarget(s.target)
	e1:SetOperation(s.operation)
	c:RegisterEffect(e1)
end
s.listed_series={SET_BOOGIE_DOWN}
s.listed_names={TOKEN_BOOGIE,CARD_BOOGIE_BOOGEYMAN}
function s.spfilter(c,e,tp,mask,rc)
	return c:IsSetCard(SET_BOOGIE_DOWN) and not c:IsCode(CARD_BOOGIE_BOOGEYMAN) and c:GetType()&Boogie.DANCE_MASK~=0
		and c:GetType()&mask==0 and c:IsCanBeSpecialSummoned(e,0,tp,false,false)
		and Duel.GetLocationCountFromEx(tp,tp,rc,c)>0
end
--the card types still on your field once rc is gone
function s.maskWithout(tp,rc)
	local _,mask=Boogie.DanceCount(tp,rc)
	return mask
end
function s.costfilter(c,e,tp)
	local mine=c:IsControler(tp) and c:IsSetCard(SET_BOOGIE_DOWN) and c:IsMonster()
	local token=c:IsControler(1-tp) and Boogie.IsToken(c)
	return (mine or token) and c:IsReleasable()
		and Duel.IsExistingMatchingCard(s.spfilter,tp,LOCATION_EXTRA,0,1,nil,e,tp,s.maskWithout(tp,mine and c or nil),mine and c or nil)
end
function s.cost(e,tp,eg,ep,ev,re,r,rp,chk)
	e:SetLabel(100)
	if chk==0 then return true end
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then
		if e:GetLabel()~=100 then return false end
		e:SetLabel(0)
		return Duel.IsExistingMatchingCard(s.costfilter,tp,LOCATION_MZONE,LOCATION_MZONE,1,nil,e,tp)
	end
	e:SetLabel(0)
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_RELEASE)
	local g=Duel.SelectMatchingCard(tp,s.costfilter,tp,LOCATION_MZONE,LOCATION_MZONE,1,1,nil,e,tp)
	Duel.Release(g,REASON_COST)
	Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,nil,1,tp,LOCATION_EXTRA)
end
function s.operation(e,tp)
	local mask=s.maskWithout(tp,nil)
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_SPSUMMON)
	local g=Duel.SelectMatchingCard(tp,s.spfilter,tp,LOCATION_EXTRA,0,1,1,nil,e,tp,mask,nil)
	if #g>0 then Duel.SpecialSummon(g,0,tp,tp,false,false,POS_FACEUP) end
end
