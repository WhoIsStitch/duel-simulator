--Ace♡Soul - Paperjack
Duel.LoadScript("acesoul.lua")
local s,id=GetID()
function s.initial_effect(c)
	--If sent from your Deck to the GY: add 1 Spell/Trap that mentions "Ace♡Soul"
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetCategory(CATEGORY_TOHAND+CATEGORY_SEARCH)
	e1:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_O)
	e1:SetProperty(EFFECT_FLAG_DELAY)
	e1:SetCode(EVENT_TO_GRAVE)
	e1:SetCountLimit(1,{id,0})
	e1:SetCondition(function(e) return e:GetHandler():IsPreviousLocation(LOCATION_DECK) end)
	e1:SetTarget(s.thtg)
	e1:SetOperation(s.thop)
	c:RegisterEffect(e1)
	--Main Phase (Quick Effect): discard this card; Fusion Summon by banishing materials from your GY, including this card
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,1))
	e2:SetCategory(CATEGORY_SPECIAL_SUMMON+CATEGORY_FUSION_SUMMON+CATEGORY_REMOVE)
	e2:SetType(EFFECT_TYPE_QUICK_O)
	e2:SetCode(EVENT_FREE_CHAIN)
	e2:SetRange(LOCATION_HAND)
	e2:SetHintTiming(0,TIMINGS_CHECK_MONSTER_E|TIMING_MAIN_END)
	e2:SetCountLimit(1,{id,1})
	e2:SetCondition(function() return Duel.IsMainPhase() end)
	e2:SetCost(Cost.SelfDiscard)
	e2:SetTarget(s.fustg)
	e2:SetOperation(s.fusop)
	c:RegisterEffect(e2)
end
s.listed_series={SET_ACE_SOUL}
function s.thfilter(c)
	return AceSoul.Mentions(c) and c:IsAbleToHand()
end
function s.thtg(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return Duel.IsExistingMatchingCard(s.thfilter,tp,LOCATION_DECK,0,1,nil) end
	Duel.SetOperationInfo(0,CATEGORY_TOHAND,nil,1,tp,LOCATION_DECK)
end
function s.thop(e,tp)
	AceSoul.Search(tp,s.thfilter)
end
--Materials come only from the GY. While the effect is being checked this card is still in the hand, so it counts too.
function s.matgroup(tp,c)
	local g=Duel.GetMatchingGroup(Fusion.IsMonsterFilter(Card.IsAbleToRemove),tp,LOCATION_GRAVE,0,nil)
	if c:IsLocation(LOCATION_HAND) then g:AddCard(c) end
	return g
end
function s.fusfilter(sc,e,tp,mg,c)
	return sc:IsSetCard(SET_ACE_SOUL) and sc:IsType(TYPE_FUSION) and sc:IsCanBeSpecialSummoned(e,SUMMON_TYPE_FUSION,tp,false,false)
		and Duel.GetLocationCountFromEx(tp,tp,nil,sc)>0 and sc:CheckFusionMaterial(mg,c,PLAYER_NONE)
end
function s.fustg(e,tp,eg,ep,ev,re,r,rp,chk)
	local c=e:GetHandler()
	if chk==0 then
		if Duel.IsPlayerAffectedByEffect(tp,CARD_SPIRIT_ELIMINATION) then return false end
		return Duel.IsExistingMatchingCard(s.fusfilter,tp,LOCATION_EXTRA,0,1,nil,e,tp,s.matgroup(tp,c),c)
	end
	Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,nil,1,tp,LOCATION_EXTRA)
	Duel.SetOperationInfo(0,CATEGORY_REMOVE,nil,1,tp,LOCATION_GRAVE)
end
function s.fusop(e,tp)
	local c=e:GetHandler()
	if not c:IsLocation(LOCATION_GRAVE) or Duel.IsPlayerAffectedByEffect(tp,CARD_SPIRIT_ELIMINATION) then return end
	local mg=s.matgroup(tp,c):Filter(aux.NecroValleyFilter(aux.TRUE),nil)
	if not mg:IsContains(c) then return end
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_SPSUMMON)
	local sc=Duel.SelectMatchingCard(tp,s.fusfilter,tp,LOCATION_EXTRA,0,1,1,nil,e,tp,mg,c):GetFirst()
	if not sc then return end
	local mat=Group.CreateGroup()
	mat:Merge(Duel.SelectFusionMaterial(tp,sc,mg,c,PLAYER_NONE))
	mat:AddCard(c) --the forced material is not always in the returned group
	sc:SetMaterial(mat)
	Duel.Remove(mat,POS_FACEUP,REASON_EFFECT|REASON_MATERIAL|REASON_FUSION)
	Duel.BreakEffect()
	if Duel.SpecialSummon(sc,SUMMON_TYPE_FUSION,tp,tp,false,false,POS_FACEUP)>0 then sc:CompleteProcedure() end
end
