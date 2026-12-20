--Ace♡Soul - Grimnath
Duel.LoadScript("acesoul.lua")
local s,id=GetID()
function s.initial_effect(c)
	c:EnableReviveLimit()
	--1 "Ace♡Soul" monster + 1+ Zombie monsters
	Fusion.AddProcMixRep(c,true,true,aux.FilterBoolFunctionEx(Card.IsRace,RACE_ZOMBIE),1,99,aux.FilterBoolFunctionEx(Card.IsSetCard,SET_ACE_SOUL))
	--If Fusion Summoned: send 1 "Ace♡Soul" or "Alia Terra" monster from your Deck to the GY
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetCategory(CATEGORY_TOGRAVE)
	e1:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_O)
	e1:SetProperty(EFFECT_FLAG_DELAY)
	e1:SetCode(EVENT_SPSUMMON_SUCCESS)
	e1:SetCountLimit(1,{id,0})
	e1:SetCondition(function(e) return e:GetHandler():IsSummonType(SUMMON_TYPE_FUSION) end)
	e1:SetTarget(s.tgtg)
	e1:SetOperation(s.tgop)
	c:RegisterEffect(e1)
	--(Quick Effect): target 1 monster in your GY; Fusion Summon 1 "Ace♡Soul" Fusion Monster using this card and it, and banish it
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,1))
	e2:SetCategory(CATEGORY_SPECIAL_SUMMON+CATEGORY_FUSION_SUMMON+CATEGORY_REMOVE)
	e2:SetType(EFFECT_TYPE_QUICK_O)
	e2:SetCode(EVENT_FREE_CHAIN)
	e2:SetProperty(EFFECT_FLAG_CARD_TARGET)
	e2:SetRange(LOCATION_MZONE)
	e2:SetHintTiming(0,TIMINGS_CHECK_MONSTER_E|TIMING_MAIN_END)
	e2:SetCountLimit(1,{id,1})
	e2:SetTarget(s.fustg)
	e2:SetOperation(s.fusop)
	c:RegisterEffect(e2)
end
s.listed_series={SET_ACE_SOUL,SET_ALIA_TERRA}
s.material_setcode={SET_ACE_SOUL}
function s.tgtg(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return Duel.IsExistingMatchingCard(AceSoul.MillFilter,tp,LOCATION_DECK,0,1,nil) end
	Duel.SetOperationInfo(0,CATEGORY_TOGRAVE,nil,1,tp,LOCATION_DECK)
end
function s.tgop(e,tp)
	AceSoul.Mill(tp,AceSoul.MillFilter)
end
function s.matfilter(tc,e,tp,c)
	if not (tc:IsMonster() and tc:IsAbleToRemove() and tc:IsCanBeEffectTarget(e)) then return false end
	local mg=Group.FromCards(c,tc)
	return Duel.IsExistingMatchingCard(function(sc) return AceSoul.IsSoulFusion(sc) and AceSoul.CanFuseWith(sc,e,tp,mg,c) end,tp,LOCATION_EXTRA,0,1,nil)
end
function s.fustg(e,tp,eg,ep,ev,re,r,rp,chk,chkc)
	local c=e:GetHandler()
	if chkc then return chkc:IsLocation(LOCATION_GRAVE) and chkc:IsControler(tp) and s.matfilter(chkc,e,tp,c) end
	if chk==0 then return Duel.IsExistingTarget(s.matfilter,tp,LOCATION_GRAVE,0,1,nil,e,tp,c) end
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_FMATERIAL)
	local g=Duel.SelectTarget(tp,s.matfilter,tp,LOCATION_GRAVE,0,1,1,nil,e,tp,c)
	Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,nil,1,tp,LOCATION_EXTRA)
	Duel.SetOperationInfo(0,CATEGORY_REMOVE,g,1,0,0)
end
function s.fusop(e,tp)
	local c=e:GetHandler()
	local tc=Duel.GetFirstTarget()
	if not (c:IsRelateToEffect(e) and c:IsFaceup() and c:IsControler(tp) and tc:IsRelateToEffect(e)) then return end
	if c:IsImmuneToEffect(e) or tc:IsImmuneToEffect(e) then return end
	AceSoul.FuseExact(e,tp,Group.FromCards(c,tc),AceSoul.IsSoulFusion)
end
