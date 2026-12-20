--Alia Terra - Hollow Ringmaster
Duel.LoadScript("acesoul.lua")
local s,id=GetID()
function s.initial_effect(c)
	c:EnableReviveLimit()
	--2+ Zombie monsters, including an "Alia Terra" monster
	Link.AddProcedure(c,aux.FilterBoolFunctionEx(Card.IsRace,RACE_ZOMBIE),2,3,s.lcheck)
	--Cannot be used as Link Material
	local e0=Effect.CreateEffect(c)
	e0:SetType(EFFECT_TYPE_SINGLE)
	e0:SetProperty(EFFECT_FLAG_CANNOT_DISABLE+EFFECT_FLAG_UNCOPYABLE)
	e0:SetCode(EFFECT_CANNOT_BE_LINK_MATERIAL)
	e0:SetValue(1)
	c:RegisterEffect(e0)
	--If Link Summoned: shuffle cards your opponent controls into the Deck, up to the number of differently named "Ace♡Soul" cards in your GY and banishment (max. 3)
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetCategory(CATEGORY_TODECK)
	e1:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_O)
	e1:SetProperty(EFFECT_FLAG_DELAY+EFFECT_FLAG_CARD_TARGET)
	e1:SetCode(EVENT_SPSUMMON_SUCCESS)
	e1:SetCountLimit(1,{id,0})
	e1:SetCondition(function(e) return e:GetHandler():IsSummonType(SUMMON_TYPE_LINK) end)
	e1:SetTarget(s.tdtg)
	e1:SetOperation(s.tdop)
	c:RegisterEffect(e1)
end
s.listed_series={SET_ACE_SOUL,SET_ALIA_TERRA}
function s.lcheck(g,lc,sumtype,tp)
	return g:IsExists(Card.IsSetCard,1,nil,SET_ALIA_TERRA,lc,sumtype,tp)
end
function s.count(tp)
	local g=Duel.GetMatchingGroup(function(c) return c:IsSetCard(SET_ACE_SOUL) and (c:IsLocation(LOCATION_GRAVE) or c:IsFaceup()) end,tp,LOCATION_GRAVE|LOCATION_REMOVED,0,nil)
	return math.min(3,g:GetClassCount(Card.GetCode))
end
function s.tdtg(e,tp,eg,ep,ev,re,r,rp,chk,chkc)
	if chkc then return chkc:IsOnField() and chkc:IsControler(1-tp) and chkc:IsAbleToDeck() end
	local n=s.count(tp)
	if chk==0 then return n>0 and Duel.IsExistingTarget(Card.IsAbleToDeck,tp,0,LOCATION_ONFIELD,1,nil) end
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_TODECK)
	local g=Duel.SelectTarget(tp,Card.IsAbleToDeck,tp,0,LOCATION_ONFIELD,1,n,nil)
	Duel.SetOperationInfo(0,CATEGORY_TODECK,g,#g,0,0)
end
function s.tdop(e,tp)
	local g=Duel.GetTargetCards(e)
	if #g>0 then Duel.SendtoDeck(g,nil,SEQ_DECKSHUFFLE,REASON_EFFECT) end
end
