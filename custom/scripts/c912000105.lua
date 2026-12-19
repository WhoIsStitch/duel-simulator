--Boogie Down with Buddy Bouncer
Duel.LoadScript("boogie.lua")
local s,id=GetID()
function s.initial_effect(c)
	--During your opponent's Main Phase (Quick Effect): Special Summon this card from your hand, then you can put a Boogie Token on their field
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetCategory(CATEGORY_SPECIAL_SUMMON+CATEGORY_TOKEN)
	e1:SetType(EFFECT_TYPE_QUICK_O)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetRange(LOCATION_HAND)
	e1:SetHintTiming(0,TIMINGS_CHECK_MONSTER|TIMING_MAIN_END)
	e1:SetCountLimit(1,id)
	e1:SetCondition(function(e,tp) return Duel.IsTurnPlayer(1-tp) and Duel.IsMainPhase() end)
	e1:SetTarget(Boogie.SelfSummonTarget)
	e1:SetOperation(s.spop)
	c:RegisterEffect(e1)
end
s.listed_series={SET_BOOGIE_DOWN}
s.listed_names={TOKEN_BOOGIE}
function s.spop(e,tp)
	local c=e:GetHandler()
	local ok=c:IsRelateToEffect(e) and Duel.SpecialSummon(c,0,tp,tp,false,false,POS_FACEUP)>0
	Boogie.ExtraLock(e,tp,2)
	if ok and Boogie.TokenRoom(tp)>0 and Duel.SelectYesNo(tp,aux.Stringid(id,1)) then
		Duel.BreakEffect()
		Boogie.PlaceTokens(e,tp,1)
	end
end
